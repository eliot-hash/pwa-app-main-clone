package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"os"
	"os/signal"
	"path"
	"path/filepath"
	"sync"
	"syscall"
	"time"

	"github.com/caarlos0/env"
	_ "github.com/pkg/errors"
	"github.com/redis/go-redis/v9"
	"github.com/segmentio/kafka-go"
)

// CancelSet holds pwaIds whose builds have been cancelled by pwa-manager.
type CancelSet struct {
	mu  sync.Mutex
	ids map[string]bool
}

func (c *CancelSet) Add(id string) {
	c.mu.Lock()
	c.ids[id] = true
	c.mu.Unlock()
}

// Consume returns true and removes the entry if the build was cancelled.
func (c *CancelSet) Consume(id string) bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.ids[id] {
		delete(c.ids, id)
		return true
	}
	return false
}

const (
	TopicBuildRequested     = "pwa.build.requested"
	TopicBuildAcknowledged  = "pwa.build.acknowledged"
	TopicBuildCancel        = "pwa.build.cancel"
	TopicPwaBuilt           = "pwa.built"
	TopicPwaBuildFailed     = "pwa.build.failed"
	TopicDeleteRequested    = "pwa.delete.requested"
	TopicPwaDeleted         = "pwa.deleted"
	TopicPwaDeleteFailed    = "pwa.delete-failed"
)

type Config struct {
	ReactAppPath    string `env:"REACT_APP_PATH" envDefault:"../pwa_vite"`
	TraeficConfPath string `env:"TRAEFIC_CONF_PATH" envDefault:"docker/docker-compose.yaml"`
	RedisHost       string `env:"REDIS_HOST" envDefault:"localhost"`
	RedisPort         string `env:"REDIS_PORT" envDefault:"6379"`
	RedisPassword     string `env:"REDIS_PASSWORD" envDefault:""`
	SftpHost          string `env:"SFTP_HOST" envDefault:"72.60.247.106"`
	SftpUser          string `env:"SFTP_USER" envDefault:"eliot"`
	SftpPassword      string `env:"SFTP_PASSWORD" envDefault:"Eliot_Password"`
	RemoteBaseDir     string `env:"REMOTE_BASE_DIR" envDefault:"/home/eliot/websites/apps"`
	KafkaBrokers      string `env:"KAFKA_BROKERS" envDefault:"kafka:9092"`
}

type NestJsKafkaMessage struct {
	Pattern string          `json:"pattern"`
	Data    json.RawMessage `json:"data"`
}

type CreateAppJob struct {
	Domain   string     `json:"domain"`
	DomainID string     `json:"domainId"`
	AppID    string     `json:"appId"`
	PwaID    string     `json:"pwaId"` // NestJS sends pwaId
	Config   *AppConfig `json:"config,omitempty"`
}

func (j *CreateAppJob) GetID() string {
	if j.AppID != "" {
		return j.AppID
	}
	return j.PwaID
}

type DeleteAppJob struct {
	Domain   string `json:"domain"`
	AppID    string `json:"appId"`
	PwaID    string `json:"pwaId"` // NestJS sends pwaId
	DomainID string `json:"domainId,omitempty"`
}

func (j *DeleteAppJob) GetID() string {
	if j.AppID != "" {
		return j.AppID
	}
	return j.PwaID
}

type BuildStatusUpdate struct {
	PwaID  string `json:"pwaId"`
	Reason string `json:"reason,omitempty"`
}

type DeleteStatusUpdate struct {
	AppID    string `json:"appId"`
	Domain   string `json:"domain"`
	DomainID string `json:"domainId,omitempty"`
	Status   string `json:"status"`
	Error    string `json:"error,omitempty"`
}

func keepAlivePinger(ctx context.Context, rdb *redis.Client) {
	ticker := time.NewTicker(30 * time.Second)
	defer ticker.Stop()

	log.Println("KeepAlive Pinger: Started.")

	for {
		select {
		case <-ticker.C:
			if err := rdb.Ping(ctx).Err(); err != nil {
				log.Printf("KeepAlive Pinger: Failed to ping Redis: %v", err)
				return
			}
			log.Println("KeepAlive Pinger: PING sent.")

		case <-ctx.Done():
			log.Println("KeepAlive Pinger: Stopping.")
			return
		}
	}
}

func main() {
	cfg := Config{}
	if err := env.Parse(&cfg); err != nil {
		log.Fatalf("%+v", err)
	}

	// Kafka Setup
	kafkaReader := kafka.NewReader(kafka.ReaderConfig{
		Brokers:     []string{cfg.KafkaBrokers},
		Topic:       TopicBuildRequested,
		GroupID:     "pwa-builder-group",
		StartOffset: kafka.FirstOffset,
		MaxWait:     3 * time.Second,
	})
	defer kafkaReader.Close()

	kafkaWriter := &kafka.Writer{
		Addr:     kafka.TCP(cfg.KafkaBrokers),
		Balancer: &kafka.LeastBytes{},
	}
	defer kafkaWriter.Close()

	kafkaDeleteReader := kafka.NewReader(kafka.ReaderConfig{
		Brokers:     []string{cfg.KafkaBrokers},
		Topic:       TopicDeleteRequested,
		GroupID:     "pwa-builder-delete-group",
		StartOffset: kafka.FirstOffset,
		MaxWait:     3 * time.Second,
	})
	defer kafkaDeleteReader.Close()

	fmt.Printf("Starting Kafka Saga worker... Waiting for jobs on topics '%s', '%s'\n", TopicBuildRequested, TopicDeleteRequested)

	workerCtx, cancelWorkers := context.WithCancel(context.Background())
	cancelSet := &CancelSet{ids: make(map[string]bool)}

	// Goroutine that feeds cancelled pwaIds into cancelSet.
	kafkaCancelReader := kafka.NewReader(kafka.ReaderConfig{
		Brokers:     []string{cfg.KafkaBrokers},
		Topic:       TopicBuildCancel,
		GroupID:     "pwa-builder-cancel-group",
		StartOffset: kafka.LastOffset,
		MaxWait:     1 * time.Second,
	})
	defer kafkaCancelReader.Close()

	go func() {
		for {
			m, err := kafkaCancelReader.ReadMessage(workerCtx)
			if err != nil {
				if workerCtx.Err() != nil {
					return
				}
				continue
			}
			var payload struct {
				PwaID    string `json:"pwaId"`
				DomainID string `json:"domainId"`
			}
			if unwrapNestJs(m.Value, &payload) == nil && payload.PwaID != "" {
				log.Printf("[SAGA] ← cancel received: pwaId=%s domainId=%s", payload.PwaID, payload.DomainID)
				cancelSet.Add(payload.PwaID)
			}
		}
	}()

	go func() {
		for {
			m, err := kafkaReader.ReadMessage(workerCtx)
			if err != nil {
				if workerCtx.Err() != nil {
					return
				}
				log.Printf("Kafka Build Reader error (retrying in 3s): %v", err)
				time.Sleep(3 * time.Second)
				continue
			}
			log.Printf("[Kafka] ← received from '%s' offset=%d raw=%s", TopicBuildRequested, m.Offset, string(m.Value))
			processSagaBuild(workerCtx, kafkaWriter, cfg, cancelSet, m.Value)
		}
	}()

	go func() {
		for {
			m, err := kafkaDeleteReader.ReadMessage(workerCtx)
			if err != nil {
				if workerCtx.Err() != nil {
					return
				}
				log.Printf("Kafka Delete Reader error (retrying in 3s): %v", err)
				time.Sleep(3 * time.Second)
				continue
			}
			log.Printf("[Kafka] ← received from '%s' offset=%d raw=%s", TopicDeleteRequested, m.Offset, string(m.Value))
			processSagaDelete(workerCtx, kafkaWriter, cfg, m.Value)
		}
	}()

	sigChan := make(chan os.Signal, 1)
	signal.Notify(sigChan, os.Interrupt, syscall.SIGTERM)
	<-sigChan

	fmt.Println("\nShutting down worker...")
	cancelWorkers()
	fmt.Println("Worker shut down gracefully")
}

func unwrapNestJs(raw []byte, dest interface{}) error {
	var envelope NestJsKafkaMessage
	if err := json.Unmarshal(raw, &envelope); err == nil && envelope.Data != nil {
		return json.Unmarshal(envelope.Data, dest)
	}
	return json.Unmarshal(raw, dest)
}

func processSagaBuild(ctx context.Context, kw *kafka.Writer, cfg Config, cancelSet *CancelSet, payload []byte) {
	var jobData CreateAppJob
	if err := unwrapNestJs(payload, &jobData); err != nil {
		log.Printf("Go Worker: Failed to unmarshal job JSON: %v. Data: %s", err, string(payload))
		return
	}

	appID := jobData.GetID()
	fmt.Printf("[SAGA] Processing build job: pwaId=%s domain=%s domainId=%s\n", appID, jobData.Domain, jobData.DomainID)

	// Step 1: acknowledge receipt so pwa-manager can validate domain is still current.
	ackPayload, _ := json.Marshal(map[string]string{"pwaId": appID, "domainId": jobData.DomainID})
	_ = kw.WriteMessages(ctx, kafka.Message{Topic: TopicBuildAcknowledged, Value: ackPayload})
	log.Printf("[SAGA] → ack sent: pwaId=%s domainId=%s", appID, jobData.DomainID)

	// Step 2: wait up to 2s for a cancel from pwa-manager (stale build detection).
	deadline := time.Now().Add(2 * time.Second)
	for time.Now().Before(deadline) {
		if cancelSet.Consume(appID) {
			log.Printf("[SAGA] build CANCELLED (stale domain): pwaId=%s domainId=%s", appID, jobData.DomainID)
			publishSagaStatus(ctx, kw, TopicPwaBuildFailed, appID, "stale build: domain was reassigned")
			return
		}
		time.Sleep(100 * time.Millisecond)
	}
	log.Printf("[SAGA] build APPROVED (no cancel): pwaId=%s — starting build", appID)

	sftpCreds := SftpCredentials{
		User:     cfg.SftpUser,
		Password: cfg.SftpPassword,
		Host:     cfg.SftpHost,
	}
	transporter, err := NewSftpUploader(sftpCreds, path.Join(cfg.RemoteBaseDir, jobData.Domain))
	if err != nil {
		publishSagaStatus(ctx, kw, TopicPwaBuildFailed, appID, fmt.Sprintf("SFTP connection failed: %v", err))
		return
	}
	defer transporter.Close()

	absLocalBuildDir, err := filepath.Abs(fmt.Sprintf("../builds/pwa_vite_%s_%s", jobData.Domain, appID))
	if err != nil {
		publishSagaStatus(ctx, kw, TopicPwaBuildFailed, appID, fmt.Sprintf("Failed to resolve build dir: %v", err))
		return
	}
	defer os.RemoveAll(absLocalBuildDir)

	buildErr := runBuild(cfg.ReactAppPath, cfg.TraeficConfPath, jobData.Domain, absLocalBuildDir, jobData.Config)
	if buildErr != nil {
		log.Printf("Job %s FAILED build: %v", appID, buildErr)
		publishSagaStatus(ctx, kw, TopicPwaBuildFailed, appID, fmt.Sprintf("Build failed: %v", buildErr))
		return
	}

	localBuildDir := path.Join(absLocalBuildDir, "dist")

	if err := transporter.Upload(localBuildDir); err != nil {
		log.Printf("SFTP upload failed for %s: %v", appID, err)
		publishSagaStatus(ctx, kw, TopicPwaBuildFailed, appID, fmt.Sprintf("SFTP upload failed: %v", err))
		return
	}

	if err := transporter.RunDockerCompose(transporter.remoteBaseDir); err != nil {
		log.Printf("SFTP running docker compose failed for %s: %v", appID, err)
		publishSagaStatus(ctx, kw, TopicPwaBuildFailed, appID, fmt.Sprintf("Deployment failed: %v", err))
		return
	}

	log.Printf("Job %s completed successfully.", appID)
	publishSagaStatus(ctx, kw, TopicPwaBuilt, appID, "")
}

type DeleteKafkaResponse struct {
	AppID    string `json:"appId"`
	DomainId string `json:"domainId,omitempty"`
	Reason   string `json:"reason,omitempty"`
}

func processSagaDelete(ctx context.Context, kw *kafka.Writer, cfg Config, payload []byte) {
	var jobData DeleteAppJob
	if err := unwrapNestJs(payload, &jobData); err != nil {
		log.Printf("Go Worker: Failed to unmarshal delete job JSON: %v. Data: %s", err, string(payload))
		return
	}

	appID := jobData.GetID()
	fmt.Printf("Processing Saga DELETE job for App ID: %s (Domain: %s)\n", appID, jobData.Domain)

	sftpCreds := SftpCredentials{
		User:     cfg.SftpUser,
		Password: cfg.SftpPassword,
		Host:     cfg.SftpHost,
	}

	remoteDir := path.Join(cfg.RemoteBaseDir, jobData.Domain)
	transporter, err := NewSftpUploader(sftpCreds, remoteDir)
	if err != nil {
		publishDeleteSagaStatus(ctx, kw, TopicPwaDeleteFailed, appID, jobData.DomainID, fmt.Sprintf("SFTP connection failed: %v", err))
		return
	}
	defer transporter.Close()

	if err := transporter.DestroyApp(remoteDir); err != nil {
		log.Printf("Delete failed for %s: %v", appID, err)
		publishDeleteSagaStatus(ctx, kw, TopicPwaDeleteFailed, appID, jobData.DomainID, fmt.Sprintf("Destroy failed: %v", err))
		return
	}

	log.Printf("Delete job %s completed successfully.", appID)
	publishDeleteSagaStatus(ctx, kw, TopicPwaDeleted, appID, jobData.DomainID, "")
}
func publishDeleteSagaStatus(ctx context.Context, kw *kafka.Writer, topic string, appId string, domainId string, errMsg string) {
	payload := DeleteKafkaResponse{
		AppID:    appId,
		DomainId: domainId,
		Reason:   errMsg,
	}
	jsonPayload, _ := json.Marshal(payload)
	err := kw.WriteMessages(ctx, kafka.Message{
		Topic: topic,
		Value: jsonPayload,
	})
	if err != nil {
		log.Printf("Failed to publish to Kafka topic %s: %v", topic, err)
	}
}

func publishSagaStatus(ctx context.Context, kw *kafka.Writer, topic string, pwaId string, reason string) {
	payload := BuildStatusUpdate{
		PwaID:  pwaId,
		Reason: reason,
	}
	jsonPayload, _ := json.Marshal(payload)
	err := kw.WriteMessages(ctx, kafka.Message{
		Topic: topic,
		Value: jsonPayload,
	})
	if err != nil {
		log.Printf("Failed to publish to Kafka topic %s: %v", topic, err)
	}
}

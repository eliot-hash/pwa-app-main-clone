package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"os"
	"os/signal"
	"path"
	"sync"
	"syscall"
	"time"

	"github.com/caarlos0/env"
	_ "github.com/pkg/errors"
	"github.com/redis/go-redis/v9"
	"github.com/segmentio/kafka-go"
)

const (
	TopicBuildRequested = "pwa.build.requested"
	TopicPwaBuilt        = "pwa.built"
	TopicPwaBuildFailed  = "pwa.build.failed"
	TopicDeleteRequested = "pwa.delete.requested"
	TopicPwaDeleted      = "pwa.deleted"
	TopicPwaDeleteFailed = "pwa.delete-failed"
)

type Config struct {
	ReactAppPath      string `env:"REACT_APP_PATH" envDefault:"../pwa_vite"`
	TraeficConfPath   string `env:"TRAEFIC_CONF_PATH" envDefault:"docker/docker-compose.yaml"`
	WorkerConcurrency int    `env:"WORKER_CONCURRENCY" envDefault:"10"`
	RedisHost         string `env:"REDIS_HOST" envDefault:"localhost"`
	RedisPort         string `env:"REDIS_PORT" envDefault:"6379"`
	RedisPassword     string `env:"REDIS_PASSWORD" envDefault:""`
	SftpHost          string `env:"SFTP_HOST" envDefault:"72.60.247.106"`
	SftpUser          string `env:"SFTP_USER" envDefault:"eliot"`
	SftpPassword      string `env:"SFTP_PASSWORD" envDefault:"Eliot_Password"`
	RemoteBaseDir     string `env:"REMOTE_BASE_DIR" envDefault:"/home/eliot/websites/apps"`
	KafkaBrokers      string `env:"KAFKA_BROKERS" envDefault:"kafka:9092"`
}

type CreateAppJob struct {
	Domain string     `json:"domain"`
	AppID  string     `json:"appId"`
	Config *AppConfig `json:"config,omitempty"`
}

type DeleteAppJob struct {
	Domain   string `json:"domain"`
	AppID    string `json:"appId"`
	DomainID string `json:"domainId,omitempty"`
}

type BuildStatusUpdate struct {
	AppID  string `json:"appId"`
	Status string `json:"status"`
	Error  string `json:"error,omitempty"`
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
		Brokers: []string{cfg.KafkaBrokers},
		Topic:   TopicBuildRequested,
		GroupID: "pwa-builder-group",
	})
	defer kafkaReader.Close()

	kafkaWriter := &kafka.Writer{
		Addr:     kafka.TCP(cfg.KafkaBrokers),
		Balancer: &kafka.LeastBytes{},
	}
	defer kafkaWriter.Close()

	kafkaDeleteReader := kafka.NewReader(kafka.ReaderConfig{
		Brokers: []string{cfg.KafkaBrokers},
		Topic:   TopicDeleteRequested,
		GroupID: "pwa-builder-delete-group",
	})
	defer kafkaDeleteReader.Close()

	fmt.Printf("Starting Kafka Saga worker with concurrency limit %d... Waiting for jobs on topics '%s', '%s'\n", cfg.WorkerConcurrency, TopicBuildRequested, TopicDeleteRequested)

	workerPool := make(chan struct{}, cfg.WorkerConcurrency)
	var wg sync.WaitGroup
	workerCtx, cancelWorkers := context.WithCancel(context.Background())

	go func() {
		for {
			m, err := kafkaReader.ReadMessage(workerCtx)
			if err != nil {
				log.Printf("Kafka Build Reader error: %v", err)
				break
			}
			workerPool <- struct{}{}
			wg.Add(1)

			go func(payload []byte) {
				defer wg.Done()
				defer func() { <-workerPool }()
				processSagaBuild(workerCtx, kafkaWriter, cfg, payload)
			}(m.Value)
		}
	}()

	go func() {
		for {
			m, err := kafkaDeleteReader.ReadMessage(workerCtx)
			if err != nil {
				log.Printf("Kafka Delete Reader error: %v", err)
				break
			}
			workerPool <- struct{}{}
			wg.Add(1)

			go func(payload []byte) {
				defer wg.Done()
				defer func() { <-workerPool }()
				processSagaDelete(workerCtx, kafkaWriter, cfg, payload)
			}(m.Value)
		}
	}()

	sigChan := make(chan os.Signal, 1)
	signal.Notify(sigChan, os.Interrupt, syscall.SIGTERM)
	<-sigChan

	fmt.Println("\nShutting down worker...")
	cancelWorkers()
	wg.Wait()
	fmt.Println("Worker shut down gracefully")
}

func processSagaBuild(ctx context.Context, kw *kafka.Writer, cfg Config, payload []byte) {
	var jobData CreateAppJob
	if err := json.Unmarshal(payload, &jobData); err != nil {
		log.Printf("Go Worker: Failed to unmarshal job JSON: %v. Data: %s", err, string(payload))
		return
	}

	fmt.Printf("Processing Saga job for App ID: %s (Domain: %s)\n", jobData.AppID, jobData.Domain)

	sftpCreds := SftpCredentials{
		User:     cfg.SftpUser,
		Password: cfg.SftpPassword,
		Host:     cfg.SftpHost,
	}
	transporter, err := NewSftpUploader(sftpCreds, path.Join(cfg.RemoteBaseDir, jobData.Domain))
	if err != nil {
		publishSagaStatus(ctx, kw, TopicPwaBuildFailed, jobData.AppID, fmt.Sprintf("SFTP connection failed: %v", err))
		return
	}
	defer transporter.Close()

	absLocalBuildDir, buildErr := runBuild(cfg.ReactAppPath, cfg.TraeficConfPath, jobData.Domain, jobData.Config)
	if buildErr != nil {
		log.Printf("Job %s FAILED build: %v", jobData.AppID, buildErr)
		publishSagaStatus(ctx, kw, TopicPwaBuildFailed, jobData.AppID, fmt.Sprintf("Build failed: %v", buildErr))
		return
	}

	localBuildDir := path.Join(absLocalBuildDir, "dist")
	defer os.RemoveAll(absLocalBuildDir)

	if err := transporter.Upload(localBuildDir); err != nil {
		log.Printf("SFTP upload failed for %s: %v", jobData.AppID, err)
		publishSagaStatus(ctx, kw, TopicPwaBuildFailed, jobData.AppID, fmt.Sprintf("SFTP upload failed: %v", err))
		return
	}

	if err := transporter.RunDockerCompose(transporter.remoteBaseDir); err != nil {
		log.Printf("SFTP running docker compose failed for %s: %v", jobData.AppID, err)
		publishSagaStatus(ctx, kw, TopicPwaBuildFailed, jobData.AppID, fmt.Sprintf("Deployment failed: %v", err))
		return
	}

	log.Printf("Job %s completed successfully.", jobData.AppID)
	publishSagaStatus(ctx, kw, TopicPwaBuilt, jobData.AppID, "")
}

type DeleteKafkaResponse struct {
	AppID    string `json:"appId"`
	DomainId string `json:"domainId,omitempty"`
	Reason   string `json:"reason,omitempty"`
}

func processSagaDelete(ctx context.Context, kw *kafka.Writer, cfg Config, payload []byte) {
	var jobData DeleteAppJob
	if err := json.Unmarshal(payload, &jobData); err != nil {
		log.Printf("Go Worker: Failed to unmarshal delete job JSON: %v. Data: %s", err, string(payload))
		return
	}

	fmt.Printf("Processing Saga DELETE job for App ID: %s (Domain: %s)\n", jobData.AppID, jobData.Domain)

	sftpCreds := SftpCredentials{
		User:     cfg.SftpUser,
		Password: cfg.SftpPassword,
		Host:     cfg.SftpHost,
	}

	remoteDir := path.Join(cfg.RemoteBaseDir, jobData.Domain)
	transporter, err := NewSftpUploader(sftpCreds, remoteDir)
	if err != nil {
		publishDeleteSagaStatus(ctx, kw, TopicPwaDeleteFailed, jobData.AppID, jobData.DomainID, fmt.Sprintf("SFTP connection failed: %v", err))
		return
	}
	defer transporter.Close()

	if err := transporter.DestroyApp(remoteDir); err != nil {
		log.Printf("Delete failed for %s: %v", jobData.AppID, err)
		publishDeleteSagaStatus(ctx, kw, TopicPwaDeleteFailed, jobData.AppID, jobData.DomainID, fmt.Sprintf("Destroy failed: %v", err))
		return
	}

	log.Printf("Delete job %s completed successfully.", jobData.AppID)
	publishDeleteSagaStatus(ctx, kw, TopicPwaDeleted, jobData.AppID, jobData.DomainID, "")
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

func publishSagaStatus(ctx context.Context, kw *kafka.Writer, topic string, appId string, errMsg string) {
	status := "SUCCESS"
	if errMsg != "" {
		status = "ERROR"
	}
	payload := BuildStatusUpdate{
		AppID:  appId,
		Status: status,
		Error:  errMsg,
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

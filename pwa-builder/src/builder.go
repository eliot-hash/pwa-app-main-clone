package main

import (
	"encoding/json"
	"fmt"
	"io"
	"log"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"strings"
	"sync"

	"github.com/pkg/errors"
)

const numCopyWorkers = 10
const pwaDataSrc = "src/pwa-data.json"

type Term struct {
	Text string `json:"text"`
}

type Tag struct {
	Text string `json:"text"`
}

type Comment struct {
	Author string `json:"author"`
	Text   string `json:"text"`
	Rating int    `json:"rating"`
	Date   string `json:"date"`
}

type CloakSegment struct {
	Name string `json:"name"`
	Geo  string `json:"geo"`
}

type CloakConfig struct {
	ID       string         `json:"id"`
	Name     string         `json:"name"`
	Segments []CloakSegment `json:"segments"`
}

type AppConfig struct {
	Name           string    `json:"name"`
	Lang           string    `json:"lang"`
	Description    string    `json:"description,omitempty"`
	Terms          []Term    `json:"terms"`
	Tags           []Tag     `json:"tags"`
	Comments       []Comment `json:"comments"`
	Events         []string  `json:"events"`
	DestinationUrl string    `json:"destinationUrl"`
	ProductUrl     string    `json:"productUrl"`
	Author         string    `json:"author,omitempty"`
	Rating         string    `json:"rating,omitempty"`

	AdsText           string       `json:"adsText,omitempty"`
	Category          string       `json:"category,omitempty"`
	CategorySubtitle  string       `json:"categorySubtitle,omitempty"`
	ReviewsCount      int          `json:"reviewsCount,omitempty"`
	ReviewsCountLabel string       `json:"reviewsCountLabel,omitempty"`
	AppSize           float64      `json:"appSize,omitempty"`
	AppSizeLabel      string       `json:"appSizeLabel,omitempty"`
	InstallCount      int          `json:"installCount,omitempty"`
	InstallCountLabel string       `json:"installCountLabel,omitempty"`
	AgeLimit          int          `json:"ageLimit,omitempty"`
	AgeLimitLabel     string       `json:"ageLimitLabel,omitempty"`
	IconUrl           string       `json:"iconUrl,omitempty"`
	GalleryUrls       []string     `json:"galleryUrls,omitempty"`
	Geos              []string     `json:"geos,omitempty"`
	Cloak             *CloakConfig `json:"cloak,omitempty"`
	PwaAppId          string       `json:"pwaAppId,omitempty"`
	VapidPublicKey    string       `json:"vapidPublicKey,omitempty"`
}

type copyJob struct {
	srcPath string
	dstPath string
}

func copyDir(src string, dst string) error {
	srcInfo, err := os.Stat(src)
	if err != nil {
		return errors.Wrap(err, "failed to stat source dir")
	}

	if err := os.MkdirAll(dst, srcInfo.Mode()); err != nil {
		return errors.Wrap(err, "failed to create dest dir")
	}

	jobs := make(chan copyJob, numCopyWorkers)
	errChan := make(chan error, numCopyWorkers)
	var wg sync.WaitGroup
	for i := 0; i < numCopyWorkers; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for job := range jobs {
				if err := copyFile(job.srcPath, job.dstPath, srcInfo.Mode()); err != nil {
					errChan <- err
				}
			}
		}()
	}

	go func() {
		defer close(jobs)

		err := filepath.Walk(src, func(path string, info os.FileInfo, walkErr error) error {
			if walkErr != nil {
				return walkErr
			}

			relPath, err := filepath.Rel(src, path)
			if err != nil {
				return errors.Wrap(err, "failed to get relative path")
			}

			dstPath := filepath.Join(dst, relPath)
			if info.IsDir() && (info.Name() == "node_modules" || info.Name() == "dist" || info.Name() == ".git") {
				return filepath.SkipDir
			}

			if info.IsDir() {
				return nil
			}

			jobs <- copyJob{srcPath: path, dstPath: dstPath}
			return nil
		})

		if err != nil {
			errChan <- err
		}
	}()

	go func() {
		wg.Wait()
		close(errChan)
	}()

	var firstError error
	for err := range errChan {
		if err != nil {
			log.Printf("ERROR during parallel copy: %v", err)
			if firstError == nil {
				firstError = err
			}
		}
	}

	return firstError
}

func copyFile(srcPath, dstPath string, baseMode os.FileMode) error {
	if err := os.MkdirAll(filepath.Dir(dstPath), baseMode); err != nil {
		return errors.Wrap(err, "failed to create dest dir")
	}

	srcFile, err := os.Open(srcPath)
	if err != nil {
		return errors.Wrapf(err, "failed to open source file %s", srcPath)
	}
	defer srcFile.Close()

	dstFile, err := os.Create(dstPath)
	if err != nil {
		return errors.Wrapf(err, "failed to create dest file %s", dstPath)
	}
	defer dstFile.Close()

	if _, err := io.Copy(dstFile, srcFile); err != nil {
		return errors.Wrapf(err, "failed to copy file content to %s", dstPath)
	}
	return nil
}

func updatePWAData(filePath string, config *AppConfig) error {
	log.Printf("Reading: %s", filePath)
	data, err := os.ReadFile(filePath)
	if err != nil {
		return fmt.Errorf("failed to read file %s: %w", filePath, err)
	}

	info, err := os.Stat(filePath)
	if err != nil {
		return fmt.Errorf("failed to get file permissions (stat): %w", err)
	}
	fileMode := info.Mode()

	var configData map[string]interface{}
	if err := json.Unmarshal(data, &configData); err != nil {
		return fmt.Errorf("failed to parse JSON (check syntax): %w", err)
	}

	if config != nil {
		configData["destinationUrl"] = config.DestinationUrl
		configData["productUrl"] = config.ProductUrl
		configData["name"] = config.Name
		configData["lang"] = config.Lang
		if config.Description != "" {
			configData["description"] = config.Description
		}
		configData["terms"] = config.Terms
		configData["tags"] = config.Tags
		configData["comments"] = config.Comments
		configData["events"] = config.Events
		if config.Author != "" {
			configData["author"] = config.Author
		}
		if config.Rating != "" {
			configData["rating"] = config.Rating
		}
		configData["adsText"] = config.AdsText
		configData["category"] = config.Category
		configData["categorySubtitle"] = config.CategorySubtitle
		configData["reviewsCount"] = config.ReviewsCount
		configData["reviewsCountLabel"] = config.ReviewsCountLabel
		configData["appSize"] = config.AppSize
		configData["appSizeLabel"] = config.AppSizeLabel
		configData["installCount"] = config.InstallCount
		configData["installCountLabel"] = config.InstallCountLabel
		configData["ageLimit"] = config.AgeLimit
		configData["ageLimitLabel"] = config.AgeLimitLabel
		configData["iconUrl"] = config.IconUrl
		configData["galleryUrls"] = config.GalleryUrls
		if config.Cloak != nil {
			configData["cloak"] = config.Cloak
		}
		if config.PwaAppId != "" {
			configData["pwaAppId"] = config.PwaAppId
		}
		if config.VapidPublicKey != "" {
			configData["vapidPublicKey"] = config.VapidPublicKey
		}
	}

	updatedData, err := json.MarshalIndent(configData, "", "  ")
	if err != nil {
		return fmt.Errorf("failed to marshal JSON back: %w", err)
	}

	if err := os.WriteFile(filePath, updatedData, fileMode); err != nil {
		return fmt.Errorf("failed to overwrite file: %w", err)
	}

	log.Printf("File %s updated successfully.", filePath)
	return nil
}

func updateTraeficConfig(filePath string, domain string) error {
	info, err := os.Stat(filePath)
	if err != nil {
		return errors.Wrap(err, "failed to stat config file")
	}
	fileMode := info.Mode()
	content, err := os.ReadFile(filePath)
	if err != nil {
		return errors.Wrap(err, "failed to read config file")
	}

	configString := string(content)
	newConfigString := strings.ReplaceAll(configString, "%s", domain)
	domainLabels := strings.ReplaceAll(domain, ".", "-")
	newConfigString = strings.ReplaceAll(newConfigString, "%f", domainLabels)

	err = os.WriteFile(filePath, []byte(newConfigString), fileMode)
	if err != nil {
		return errors.Wrap(err, "failed to write updated config file")
	}

	log.Printf("Successfully updated %s with domain %s", filePath, domain)
	return nil
}

func runBuild(reactAppPath string, traeficConfSrc string, domain string, config *AppConfig) (string, error) {
	localBuildDir := fmt.Sprintf("../builds/pwa_vite_%s", domain)
	err := copyDir(reactAppPath, localBuildDir)
	if err != nil {
		return "", errors.Wrapf(err, "Error during creating copy of directory %s", localBuildDir)
	}
	absLocalBuildDir, err := filepath.Abs(localBuildDir)
	if err != nil {
		return "", errors.Wrap(err, "failed to get absolute path for build dir")
	}
	err = updatePWAData(path.Join(absLocalBuildDir, pwaDataSrc), config)
	if err != nil {
		return "", err
	}
	log.Printf("pwa-data.json updated successfully.")

	// Reuse node_modules from the pre-installed template (avoids npm install on every build)
	absReactAppPath, err := filepath.Abs(reactAppPath)
	if err != nil {
		return "", errors.Wrap(err, "failed to resolve absolute path for react app template")
	}
	templateNodeModules := filepath.Join(absReactAppPath, "node_modules")
	buildNodeModules := filepath.Join(absLocalBuildDir, "node_modules")
	os.Remove(buildNodeModules) // remove stale symlink from previous build if present; ignore error
	if err := os.Symlink(templateNodeModules, buildNodeModules); err != nil {
		return "", errors.Wrapf(err, "failed to symlink node_modules from template to build dir")
	}
	log.Printf("node_modules symlinked from template, skipping npm install")
	log.Printf("BUILDER: Starting npm build for App: %s", domain)

	cmd := exec.Command("npm", "run", "build", "--prefix", localBuildDir)
	cmd.Dir = "."

	output, err := cmd.CombinedOutput()
	if err != nil {
		log.Printf("BUILD FAILED for %s: %s\nOutput:\n%s", domain, err.Error(), string(output))
		return "", errors.Wrapf(err, "build failed for %s", domain)
	}

	if err := os.MkdirAll(absLocalBuildDir, 0755); err != nil {
		return "", errors.Wrapf(err, "failed to create build output dir: %s", absLocalBuildDir)
	}

	traeficConfDest := path.Join(absLocalBuildDir, "dist/docker-compose.yaml")
	log.Printf("Copying docker config to %s", absLocalBuildDir)

	absTraeficConfSrc, err := filepath.Abs(traeficConfSrc)
	if err != nil {
		return "", errors.Wrap(err, "failed to resolve absolute path for traeficConfSrc")
	}

	srcInfo, err := os.Stat(absTraeficConfSrc)
	if err != nil {
		return "", errors.Wrapf(err, "failed to stat traeficConfSrc at %s", absTraeficConfSrc)
	}

	if err := copyFile(absTraeficConfSrc, traeficConfDest, srcInfo.Mode()); err != nil {
		return "", errors.Wrapf(err, "failed to copy docker-compose.yaml")
	}

	err = updateTraeficConfig(traeficConfDest, domain)
	if err != nil {
		return "", err
	}
	log.Printf("Traefic config copied successfully.")

	nginxConfDest := path.Join(absLocalBuildDir, "dist/nginx.conf")
	if err := generateNginxConfig(nginxConfDest, config); err != nil {
		return "", errors.Wrapf(err, "failed to generate nginx.conf")
	}
	log.Printf("nginx.conf generated successfully.")

	log.Printf("BUILD SUCCESS.Output dir: %s", absLocalBuildDir)
	return absLocalBuildDir, nil
}

func generateNginxConfig(destPath string, config *AppConfig) error {
    var allowedCountries []string
    if config != nil && config.Cloak != nil {
        for _, seg := range config.Cloak.Segments {
            if seg.Geo != "" {
                parts := strings.Split(seg.Geo, ",")
                for _, p := range parts {
                    p = strings.TrimSpace(p)
                    if p != "" {
                        allowedCountries = append(allowedCountries, p)
                    }
                }
            }
        }
    }

    hasCloak := config != nil && (config.Cloak != nil || len(config.Geos) > 0)
    if config == nil {
        log.Printf("DEBUG generateNginxConfig: config is NIL")
    } else if config.Cloak == nil {
        log.Printf("DEBUG generateNginxConfig: config.Cloak is NIL (Cloak deactivated or missing in payload for domain)")
    } else {
        log.Printf("DEBUG generateNginxConfig: Cloak is present! Segments count: %d", len(config.Cloak.Segments))
    }

    geoList := allowedCountries
    if len(geoList) == 0 && config != nil && len(config.Geos) > 0 {
        geoList = config.Geos
    }

    var sb strings.Builder
    
    sb.WriteString("log_format custom_debug '$remote_addr - $remote_user [$time_local] \"$request\" ' \n")
    sb.WriteString("                       '$status $body_bytes_sent \"$http_referer\" \"$http_user_agent\" ' \n")
    sb.WriteString("                       'Geo: $http_cf_ipcountry Allowed: $allowed_country';\n\n")

    sb.WriteString("map $http_cf_ipcountry $allowed_country {\n")
    sb.WriteString("    default " + func() string { if len(geoList) > 0 { return "0" } else { return "1" } }() + ";\n")
    for _, c := range geoList {
        sb.WriteString(fmt.Sprintf("    %s 1;\n", strings.ToUpper(strings.TrimSpace(c))))
    }
    sb.WriteString("}\n\n")

    sb.WriteString("server {\n")
    sb.WriteString("    listen 80;\n")
    sb.WriteString("    server_name _;\n\n")
    sb.WriteString("    root /usr/share/nginx/html;\n")
    sb.WriteString("    index index.html;\n\n")
    sb.WriteString("    access_log /dev/stdout custom_debug;\n")
    sb.WriteString("    error_log /dev/stderr debug;\n\n")
    sb.WriteString("    # Docker DNS resolver\n")
    sb.WriteString("    resolver 127.0.0.11 valid=30s;\n\n")

    if hasCloak {
        sb.WriteString("    location = /validate {\n")
        sb.WriteString("        internal;\n")
        sb.WriteString("        proxy_pass http://cloak-service:5100/check-bot-or-vpn;\n")
        sb.WriteString("        proxy_pass_request_body off;\n")
        sb.WriteString("        proxy_set_header Content-Length \"\";\n")
        sb.WriteString("        proxy_set_header X-Original-URI $request_uri;\n")
        sb.WriteString("        proxy_set_header X-Real-IP $remote_addr;\n")
        sb.WriteString("        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;\n")
        sb.WriteString("        proxy_method GET;\n")
        sb.WriteString("        proxy_connect_timeout 2s;\n")
        sb.WriteString("        proxy_read_timeout 2s;\n")
        sb.WriteString("    }\n\n")
    }

    sb.WriteString("    location / {\n")
    if len(geoList) > 0 {
        sb.WriteString("        if ($allowed_country = 0) {\n")
        sb.WriteString("            rewrite ^ /bakery.html last;\n")
        sb.WriteString("        }\n")
    }
    if hasCloak {
        sb.WriteString("        auth_request /validate;\n")
        sb.WriteString("        error_page 403 = @forbidden;\n")
    }

    sb.WriteString("        try_files $uri $uri/ /index.html =404;\n")
    sb.WriteString("    }\n")

    sb.WriteString("\n    location = /bakery.html {\n")
    sb.WriteString("        try_files $uri =404;\n")
    sb.WriteString("    }\n")

    if hasCloak {
        sb.WriteString("\n    location @forbidden {\n")
        sb.WriteString("        return 403 \"Forbidden by Cloak\";\n")
        sb.WriteString("    }\n")
    }
    sb.WriteString("}\n")

    if err := os.WriteFile(destPath, []byte(sb.String()), 0644); err != nil {
        return err
    }

    bakeryPath := filepath.Join(filepath.Dir(destPath), "bakery.html")
    bakeryHTML := `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>French Bakery Artisan</title>
    <style>
        body { margin: 0; padding: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 100vh; background-color: #f8f4f0; font-family: 'Georgia', serif; color: #4a3427; text-align: center; padding: 20px; box-sizing: border-box; }
        .container { background: white; padding: 40px; border-radius: 12px; box-shadow: 0 4px 15px rgba(0,0,0,0.05); max-width: 600px; width: 100%; }
        h1 { font-size: 2.2rem; margin: 0 0 15px; color: #6d4c41; }
        p { font-size: 1.1rem; margin: 0 0 25px; line-height: 1.6; }
        .info { border-top: 1px dashed #d7ccc8; padding-top: 25px; text-align: left; display: inline-block; }
        .info-item { margin-bottom: 12px; font-size: 0.95rem; display: flex; align-items: flex-start; }
        .info-item b { width: 100px; display: inline-block; color: #8d6e63; }
    </style>
</head>
<body>
    <div class="container">
        <h1>Boulangerie Artisanale</h1>
        <p>Welcome to our bakery! Unfortunately, delivery to your region is currently unavailable, but we are always happy to see you at our location in Paris.</p>
        <div class="info">
            <div class="info-item"><b>Address:</b> 12 Rue de la Paix, 75002 Paris, France</div>
            <div class="info-item"><b>Phone:</b> +33 1 42 61 54 63</div>
            <div class="info-item"><b>Hours:</b> Mon-Sat: 07:00 - 20:00, Sun: 08:00 - 13:00</div>
            <div class="info-item"><b>Email:</b> hello@boulangerie-artisanale.fr</div>
        </div>
    </div>
</body>
</html>`
    if err := os.WriteFile(bakeryPath, []byte(bakeryHTML), 0644); err != nil {
        return err
    }

    return nil
}
package handlers

import (
	"briworld/internal/database"
	"briworld/internal/models"
	"context"
	"encoding/json"
	"fmt"
	"image"
	_ "image/gif"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"log"
	"mime/multipart"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/cloudinary/cloudinary-go/v2"
	"github.com/cloudinary/cloudinary-go/v2/api/uploader"
	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
)

type AvatarHandler struct {
	db  *database.GormDB
	cld *cloudinary.Cloudinary
}

func NewAvatarHandler(db *database.GormDB) *AvatarHandler {
	var cld *cloudinary.Cloudinary
	var err error

	// Try to initialize from environment variable first
	cloudinaryURL := os.Getenv("CLOUDINARY_API_ENVIRONMENT_VARIABLE")
	if cloudinaryURL != "" {
		cld, err = cloudinary.NewFromURL(cloudinaryURL)
		if err != nil {
			log.Printf("Warning: Cloudinary URL configuration invalid")
		}
	}

	// Fallback: Initialize from individual credentials
	if cld == nil {
		cloudName := os.Getenv("CLOUDINARY_CLOUD_NAME")
		if cloudName == "" {
			cloudName = os.Getenv("CLOUDINARY_ClOUD_NAME") // Fallback for typo
		}
		apiKey := os.Getenv("CLOUDINARY_API_KEY")
		apiSecret := os.Getenv("CLOUDINARY_API_SECRET")

		if cloudName != "" && apiKey != "" && apiSecret != "" {
			cld, err = cloudinary.NewFromParams(cloudName, apiKey, apiSecret)
			if err != nil {
				log.Printf("Warning: Cloudinary configuration invalid")
			}
		}
	}

	if cld == nil {
		log.Printf("Warning: Cloudinary not configured - avatars will not be uploaded")
	}

	return &AvatarHandler{db: db, cld: cld}
}

func (h *AvatarHandler) parseUserID(c *fiber.Ctx) (uuid.UUID, error) {
	userIDVal := c.Locals("user_id")
	switch v := userIDVal.(type) {
	case uuid.UUID:
		return v, nil
	case string:
		return uuid.Parse(v)
	default:
		return uuid.Nil, fmt.Errorf("invalid user ID format")
	}
}

// Limit upload bytes and dimensions before storage. SVG, HTML and arbitrary
// animation JSON are intentionally unsupported; extension alone is not evidence.
func validateAssetFile(file *multipart.FileHeader, allowed map[string]bool) (string, string, error) {
	if file.Size <= 0 || file.Size > 5*1024*1024 {
		return "", "", fmt.Errorf("choose an image smaller than 5 MB")
	}
	src, err := file.Open()
	if err != nil {
		return "", "", fmt.Errorf("invalid image")
	}
	defer src.Close()
	var head [512]byte
	n, _ := io.ReadFull(src, head[:])
	mime := http.DetectContentType(head[:n])
	ext := strings.ToLower(filepath.Ext(file.Filename))
	expected := map[string]string{".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".gif": "image/gif", ".webp": "image/webp"}[ext]
	if expected == "" || expected != mime {
		return "", "", fmt.Errorf("choose a valid JPEG, PNG, GIF or WebP image")
	}
	if _, err = src.Seek(0, io.SeekStart); err != nil {
		return "", "", fmt.Errorf("invalid image")
	}
	if mime == "image/webp" {
		// WebP is validated by Cloudinary's image decoding; no raw local WebP fallback.
	} else {
		cfg, _, err := image.DecodeConfig(src)
		if err != nil || cfg.Width < 1 || cfg.Height < 1 || cfg.Width > 4096 || cfg.Height > 4096 || int64(cfg.Width)*int64(cfg.Height) > 16000000 {
			return "", "", fmt.Errorf("invalid image or dimensions exceed limit")
		}
	}
	kind := "image"
	if mime == "image/gif" {
		kind = "gif"
	}
	if !allowed[kind] {
		return "", "", fmt.Errorf("image type is not allowed")
	}
	return kind, "image", nil
}

func (h *AvatarHandler) uploadToCloudinary(file *multipart.FileHeader, publicID, folder, resourceType string) (string, error) {
	if h.cld == nil {
		return "", fmt.Errorf("upload service not configured")
	}

	src, err := file.Open()
	if err != nil {
		return "", fmt.Errorf("failed to read file")
	}
	defer src.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	uploadResult, err := h.cld.Upload.Upload(ctx, src, uploader.UploadParams{
		PublicID:     publicID,
		Folder:       folder,
		ResourceType: resourceType,
	})
	if err != nil {
		return "", err
	}

	if safeProfileImageURL(uploadResult.SecureURL) == "" {
		return "", fmt.Errorf("upload returned invalid image URL")
	}
	return uploadResult.SecureURL, nil
}

func saveUploadedFile(file *multipart.FileHeader, destination string) error {
	src, err := file.Open()
	if err != nil {
		return fmt.Errorf("failed to read file")
	}
	defer src.Close()

	dst, err := os.Create(destination)
	if err != nil {
		return fmt.Errorf("failed to create file")
	}
	defer dst.Close()

	if _, err := io.Copy(dst, src); err != nil {
		return fmt.Errorf("failed to write file")
	}

	return nil
}

func (h *AvatarHandler) uploadAsset(file *multipart.FileHeader, publicID, folder, resourceType string) (string, string, error) {
	if h.cld != nil {
		url, err := h.uploadToCloudinary(file, publicID, folder, resourceType)
		if err == nil {
			return url, "cloudinary", nil
		}
		return "", "", fmt.Errorf("upload service unavailable")
	}

	if os.Getenv("ENV") != "development" || strings.EqualFold(filepath.Ext(file.Filename), ".webp") {
		return "", "", fmt.Errorf("upload service unavailable")
	}
	cleanFolder := strings.TrimPrefix(filepath.Clean(folder), "/")
	diskDir := filepath.Join("uploads", cleanFolder)
	if err := os.MkdirAll(diskDir, 0o755); err != nil {
		return "", "", fmt.Errorf("failed to create upload directory")
	}

	filename := uuid.NewString() + strings.ToLower(filepath.Ext(file.Filename))
	diskPath := filepath.Join(diskDir, filename)
	if err := saveUploadedFile(file, diskPath); err != nil {
		return "", "", err
	}

	return fmt.Sprintf("/uploads/%s/%s", filepath.ToSlash(cleanFolder), filename), "local", nil
}

func (h *AvatarHandler) createProfileAsset(userID uuid.UUID, kind, assetType string, file *multipart.FileHeader, url, publicID, resourceType, provider string, metadata map[string]any) {
	metadataJSON, _ := json.Marshal(metadata)
	row := models.ProfileAsset{
		UserID:       userID,
		Kind:         kind,
		AssetType:    assetType,
		Name:         file.Filename,
		URL:          url,
		PublicID:     publicID,
		ResourceType: resourceType,
		MimeType:     file.Header.Get("Content-Type"),
		FileSize:     file.Size,
		Provider:     provider,
		MetadataJSON: string(metadataJSON),
	}
	if err := h.db.DB.Create(&row).Error; err != nil {
		log.Printf("Warning: failed to persist profile asset metadata: %v", err)
	}
}

// UploadAvatar handles avatar file upload to Cloudinary
func (h *AvatarHandler) UploadAvatar(c *fiber.Ctx) error {
	userID, err := h.parseUserID(c)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid user ID",
		})
	}

	// Get uploaded file
	file, err := c.FormFile("avatar")
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "No file uploaded",
		})
	}

	assetType, resourceType, err := validateAssetFile(file, map[string]bool{
		"image": true,
		"gif":   true,
	})
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": err.Error(),
		})
	}

	publicID := fmt.Sprintf("briworld/avatars/%s", userID.String())
	avatarURL, provider, err := h.uploadAsset(
		file,
		publicID,
		"briworld/avatars",
		resourceType,
	)
	if err != nil {
		log.Printf("Error uploading to Cloudinary: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to upload avatar",
		})
	}

	if err := h.db.DB.Model(&models.User{}).Where("id = ?", userID).Updates(map[string]any{
		"avatar_url":  avatarURL,
		"avatar_type": assetType,
	}).Error; err != nil {
		log.Printf("Error updating avatar URL: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to update avatar",
		})
	}

	h.createProfileAsset(userID, "avatar", assetType, file, avatarURL, publicID, resourceType, provider, map[string]any{
		"usage": "current_avatar",
	})

	return c.JSON(fiber.Map{
		"message":     "Avatar uploaded successfully",
		"avatar_url":  avatarURL,
		"avatar_type": assetType,
	})
}

// DeleteAvatar handles avatar deletion
func (h *AvatarHandler) DeleteAvatar(c *fiber.Ctx) error {
	userID, err := h.parseUserID(c)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid user ID",
		})
	}

	// Delete from Cloudinary
	if h.cld != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()

		_, err := h.cld.Upload.Destroy(ctx, uploader.DestroyParams{
			PublicID: fmt.Sprintf("briworld/avatars/%s", userID.String()),
		})
		if err != nil {
			log.Printf("Warning: Failed to delete from Cloudinary: %v", err)
		}
	}

	// Update user's avatar URL to empty
	if err := h.db.DB.Model(&models.User{}).Where("id = ?", userID).Updates(map[string]any{
		"avatar_url":  "",
		"avatar_type": "image",
	}).Error; err != nil {
		log.Printf("Error updating avatar URL: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to delete avatar",
		})
	}

	return c.JSON(fiber.Map{
		"message": "Avatar deleted successfully",
	})
}

func (h *AvatarHandler) UploadBanner(c *fiber.Ctx) error {
	userID, err := h.parseUserID(c)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid user ID"})
	}

	file, err := c.FormFile("banner")
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "No file uploaded"})
	}

	assetType, resourceType, err := validateAssetFile(file, map[string]bool{
		"image": true,
		"gif":   true,
	})
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
	}

	publicID := fmt.Sprintf("briworld/banners/%s", userID.String())
	bannerURL, provider, err := h.uploadAsset(
		file,
		publicID,
		"briworld/banners",
		resourceType,
	)
	if err != nil {
		log.Printf("Error uploading banner: %v", err)
		return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{"error": "Banner upload unavailable"})
	}

	if err := h.db.DB.Model(&models.User{}).Where("id = ?", userID).Updates(map[string]any{
		"banner_url":  bannerURL,
		"banner_type": assetType,
	}).Error; err != nil {
		log.Printf("Error updating banner metadata: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to save banner metadata"})
	}

	h.createProfileAsset(userID, "banner", assetType, file, bannerURL, publicID, resourceType, provider, map[string]any{
		"usage": "current_banner",
	})

	return c.JSON(fiber.Map{
		"message":     "Banner uploaded successfully",
		"banner_url":  bannerURL,
		"banner_type": assetType,
	})
}

func (h *AvatarHandler) DeleteBanner(c *fiber.Ctx) error {
	userID, err := h.parseUserID(c)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid user ID"})
	}

	if h.cld != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		_, err := h.cld.Upload.Destroy(ctx, uploader.DestroyParams{
			PublicID: fmt.Sprintf("briworld/banners/%s", userID.String()),
		})
		if err != nil {
			log.Printf("Warning: Failed to delete banner from Cloudinary: %v", err)
		}
	}

	if err := h.db.DB.Model(&models.User{}).Where("id = ?", userID).Updates(map[string]any{
		"banner_url":  "",
		"banner_type": "image",
	}).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to delete banner"})
	}

	return c.JSON(fiber.Map{"message": "Banner deleted successfully"})
}

func (h *AvatarHandler) UploadAvatarDecoration(c *fiber.Ctx) error {
	userID, err := h.parseUserID(c)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid user ID"})
	}

	file, err := c.FormFile("avatar_decoration")
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "No file uploaded"})
	}

	assetType, resourceType, err := validateAssetFile(file, map[string]bool{
		"image": true,
		"gif":   true,
	})
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
	}

	publicID := fmt.Sprintf("briworld/avatar-decorations/%s", userID.String())
	decorationURL, provider, err := h.uploadAsset(
		file,
		publicID,
		"briworld/avatar-decorations",
		resourceType,
	)
	if err != nil {
		log.Printf("Error uploading avatar decoration: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to upload avatar decoration"})
	}

	if err := h.db.DB.Model(&models.User{}).Where("id = ?", userID).Updates(map[string]interface{}{
		"avatar_decoration_url":    decorationURL,
		"avatar_decoration_preset": "",
	}).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to update avatar decoration"})
	}

	h.createProfileAsset(userID, "decoration", assetType, file, decorationURL, publicID, resourceType, provider, map[string]any{
		"usage": "avatar_decoration",
	})

	return c.JSON(fiber.Map{
		"message":               "Avatar decoration uploaded successfully",
		"avatar_decoration_url": decorationURL,
		"asset_type":            assetType,
	})
}

func (h *AvatarHandler) DeleteAvatarDecoration(c *fiber.Ctx) error {
	userID, err := h.parseUserID(c)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid user ID"})
	}

	if h.cld != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		_, err := h.cld.Upload.Destroy(ctx, uploader.DestroyParams{
			PublicID: fmt.Sprintf("briworld/avatar-decorations/%s", userID.String()),
		})
		if err != nil {
			log.Printf("Warning: Failed to delete avatar decoration from Cloudinary: %v", err)
		}
	}

	if err := h.db.DB.Model(&models.User{}).Where("id = ?", userID).Updates(map[string]interface{}{
		"avatar_decoration_url":    "",
		"avatar_decoration_preset": "",
	}).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to delete avatar decoration"})
	}

	return c.JSON(fiber.Map{"message": "Avatar decoration deleted successfully"})
}

func (h *AvatarHandler) ListProfileAssets(c *fiber.Ctx) error {
	userID, err := h.parseUserID(c)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid user ID"})
	}

	var assets []models.ProfileAsset
	if err := h.db.DB.Where("user_id = ?", userID).Order("created_at desc").Find(&assets).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to load assets"})
	}

	return c.JSON(fiber.Map{"assets": assets})
}

func (h *AvatarHandler) UploadProfileAsset(c *fiber.Ctx) error {
	return c.Status(403).JSON(fiber.Map{"error": "Advanced decoration asset uploads are unavailable"})
}

func (h *AvatarHandler) DeleteProfileAsset(c *fiber.Ctx) error {
	userID, err := h.parseUserID(c)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid user ID"})
	}

	assetID, err := uuid.Parse(c.Params("assetId"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid asset ID"})
	}

	var asset models.ProfileAsset
	if err := h.db.DB.Where("id = ? AND user_id = ?", assetID, userID).First(&asset).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Asset not found"})
	}

	if asset.Provider == "cloudinary" && h.cld != nil && strings.HasPrefix(asset.PublicID, "briworld/profile-assets/"+userID.String()+"/") && asset.ResourceType == "image" {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		_, err := h.cld.Upload.Destroy(ctx, uploader.DestroyParams{
			PublicID:     asset.PublicID,
			ResourceType: asset.ResourceType,
		})
		if err != nil {
			log.Printf("Warning: failed to delete profile asset from cloudinary: %v", err)
		}
	} else if asset.Provider == "local" && strings.HasPrefix(asset.URL, "/uploads/") {
		localPath := filepath.Clean(strings.TrimPrefix(asset.URL, "/"))
		if strings.HasPrefix(localPath, "uploads/briworld/profile-assets/") && filepath.Dir(localPath) == "uploads/briworld/profile-assets" {
			if err := os.Remove(localPath); err != nil && !os.IsNotExist(err) {
				log.Printf("Warning: failed to delete local profile asset: %v", err)
			}
		}
	}

	if err := h.db.DB.Delete(&asset).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to delete asset"})
	}

	return c.JSON(fiber.Map{"message": "Asset deleted successfully"})
}

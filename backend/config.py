import os
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), "..", ".env"))

BASE_URL = os.getenv("FREELLM_BASE_URL", "").strip()   # set in .env
API_KEY = os.getenv("FREELLM_API_KEY", "").strip()     # set in .env
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
GEN_DIR = os.path.join(ROOT, "generated_files")
DEFAULT_MODEL = "auto"  # FreeLLMAPI's own fallback chain

# ---- media generation (all optional; defaults match your tested FreeLLMAPI models) ----
IMAGE_MODEL = os.getenv("IMAGE_MODEL", "cogview-3-flash").strip()
VIDEO_MODEL = os.getenv("VIDEO_MODEL", "cogvideox-flash").strip()
IMAGE_SIZE = os.getenv("IMAGE_SIZE", "1024x1024").strip()
IMAGE_TIMEOUT = float(os.getenv("IMAGE_TIMEOUT", "180"))     # seconds to wait for an image
VIDEO_TIMEOUT = float(os.getenv("VIDEO_TIMEOUT", "900"))     # videos are slow: 15 minutes
IMAGE_MAX_MB = int(os.getenv("IMAGE_MAX_MB", "25"))
VIDEO_MAX_MB = int(os.getenv("VIDEO_MAX_MB", "200"))
IMG_DIR = os.path.join(GEN_DIR, "images")
VID_DIR = os.path.join(GEN_DIR, "videos")

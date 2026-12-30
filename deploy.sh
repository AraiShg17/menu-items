#!/usr/bin/env bash
set -euo pipefail

# Fixed deployment target (requested)
PROJECT_ID="home-items-app"
PROJECT_NUMBER="714015956955"
REGION="asia-northeast1"
SERVICE_NAME="menu-items"
REPOSITORY_NAME="cloud-run-source-deploy"

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

if ! command -v gcloud >/dev/null 2>&1; then
  echo "gcloud CLI が見つかりません。先にインストールしてください。"
  exit 1
fi

ACTIVE_ACCOUNT="$(gcloud auth list --filter=status:ACTIVE --format='value(account)' 2>/dev/null || true)"
if [[ -z "$ACTIVE_ACCOUNT" ]]; then
  echo "gcloud にログインされていません。次を実行してください:"
  echo "  gcloud auth login"
  exit 1
fi
if [[ "$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')" != "$PROJECT_NUMBER" ]]; then
  echo "対象プロジェクトの番号が一致しません。" >&2
  exit 1
fi

IMAGE_TAG="$(date +%Y%m%d-%H%M%S)"
IMAGE_URI="${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPOSITORY_NAME}/${SERVICE_NAME}:${IMAGE_TAG}"

echo "Image: ${IMAGE_URI}"

# Cloud Build builds and pushes the image. The caller deploys it after a successful build.
gcloud builds submit \
  --project "$PROJECT_ID" \
  --service-account="projects/$PROJECT_ID/serviceAccounts/menu-items-build@$PROJECT_ID.iam.gserviceaccount.com" \
  --config cloudbuild.yaml \
  --substitutions "_SERVICE_NAME=${SERVICE_NAME},_REGION=${REGION},_REPOSITORY=${REPOSITORY_NAME},_IMAGE_TAG=${IMAGE_TAG}"

preview=()
if [[ -n "${PREVIEW_TAG:-}" ]]; then
  preview=(--no-traffic --tag="$PREVIEW_TAG")
fi

gcloud run deploy "$SERVICE_NAME" \
  --project "$PROJECT_ID" --region "$REGION" --image "$IMAGE_URI" \
  --service-account="menu-items-runtime@$PROJECT_ID.iam.gserviceaccount.com" \
  --set-secrets=OPEN_AI_API_KEY=OPEN_AI_API_KEY:latest \
  --min=0 --max=1 --quiet \
  "${preview[@]}"

URL="$(gcloud run services describe "$SERVICE_NAME" --project "$PROJECT_ID" --region "$REGION" --format='value(status.url)')"

echo ""
echo "Deployed successfully"
echo "Service URL: ${URL}"
echo "Image: ${IMAGE_URI}"

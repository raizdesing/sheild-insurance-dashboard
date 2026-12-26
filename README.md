# Shield Mutual Insurance — AWS dashboard

Five-tab browser interface for the Account 0 Spring Cloud API Gateway. It is a private development console, not an internet-ready customer portal. The cloud version replaces the Python proxy with Nginx. UI listens only on EC2 loopback port 8090, and Nginx forwards allowed business prefixes and gateway health to fixed host address 127.0.0.1:8080. No gateway IP or credentials are stored in source code or browser settings. CI publishing uses GitHub Actions secrets.

## Architecture

Browser → SSH tunnel → EC2 127.0.0.1:8090 (dashboard container, Linux host network) → EC2 127.0.0.1:8080 (existing Spring Gateway) → Eureka-discovered services.

Use the existing Account 0 Gateway EC2, not the Discovery server EC2 unless they are the same host. The gateway must publish port 8080 on the Linux host. Verify first. The UI uses host networking for simple access to the already published gateway. Do not expose the UI or API to the public internet without authentication, TLS, and authorization.

## Deployment checklist

### 1. Verify AWS account and region

Use CloudShell in Account 0:
```bash
aws sts get-caller-identity
REGION=ap-southeast-2
aws ecr describe-repositories --region "$REGION" --repository-names sheild-insurance-dashboard
```
Use the actual region where your Account 0 ECR is located. This guide assumes Sydney based on the project. If the repository does not exist, create it:
```bash
aws ecr create-repository --region "$REGION" --repository-name sheild-insurance-dashboard --image-tag-mutability IMMUTABLE --image-scanning-configuration scanOnPush=true
```
The workflow pushes an image tagged with the exact Git commit SHA; an immutable tag cannot be overwritten. Re-run a completed publish only for a new commit, or use the already published image.

### 2. Configure GitHub Actions IAM (long-lived IAM user access keys)

In Account 0 IAM, create a customer-managed permissions policy from iam/ecr-push.json; replace ACCOUNT0_ID and the region if necessary. Name the policy `ShieldDashboardECRPushPolicy`. Create a dedicated IAM user `ShieldDashboardGitHubPublisher` without console access, and attach this policy only. Do not grant administrator access or use root access keys. Create an access key on the user's Security credentials tab for a third-party service. Keep the secret private and copy it directly into the repository's GitHub Actions secret settings. Rotate or revoke the keys when no longer needed. Protect main and restrict collaborators because workflows can publish to ECR. The optional OIDC trust template is retained for a future migration and is not used by the current workflow.

### 3. Configure GitHub and run CI

Repository → Settings → Secrets and variables → Actions → Secrets → New repository secret:
- AWS_ACCESS_KEY_ID = the dedicated IAM user's access key ID
- AWS_SECRET_ACCESS_KEY = the dedicated IAM user's secret access key

Repository → Settings → Secrets and variables → Actions → Variables → New repository variable:
- AWS_REGION = ap-southeast-2 (or actual region)

Set secrets before setting the region variable. Never paste access keys into the repository source, workflow YAML, chat, or logs. Actions → Shield Dashboard CI and ECR → Run workflow (main). The pipeline builds/tests/scans but skips ECR publishing until AWS_REGION is set; with a region but missing secrets the publish step fails safely. Verify successful tests, container scan and publish, then copy the full image URI shown in the workflow job summary or from AWS ECR → Images. A HIGH/CRITICAL fixable vulnerability blocks publication and must be resolved; don't disable the scan. SonarCloud is not configured for this frontend workflow.

### 4. Verify EC2 and permissions

Use SSH into the existing API Gateway EC2. From EC2:
```bash
sudo docker ps
curl -i http://127.0.0.1:8080/actuator/health
sudo ss -lntp | grep -E ':8080|:8090'
aws sts get-caller-identity
```
Gateway health should return HTTP 200 and UP. Port 8090 must be free. The host must have Docker running. If Docker isn't installed on Amazon Linux 2023: sudo dnf install -y docker; sudo systemctl enable --now docker.

The instance needs an IAM instance profile with ECR pull permissions. If not already present, attach iam/ecr-pull.json to its existing EC2 role (replace ACCOUNT0_ID and region); do not replace a role needed by the gateway. Do not copy access keys to the EC2 instance. The instance must be able to reach ECR and S3 for pulls.

### 5. Authenticate, pull and run on Gateway EC2

Paste your own Account 0 ID and exact IMAGE_TAG copied from the successful GitHub workflow.
```bash
REGION=ap-southeast-2
ACCOUNT_ID=YOUR_12_DIGIT_ACCOUNT0_ID
IMAGE_TAG=YOUR_FULL_GIT_COMMIT_SHA
REGISTRY="$ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com"
IMAGE="$REGISTRY/sheild-insurance-dashboard:$IMAGE_TAG"

aws ecr get-login-password --region "$REGION" | sudo docker login --username AWS --password-stdin "$REGISTRY"
sudo docker pull "$IMAGE"
sudo docker run -d --name shield-dashboard --network host --restart unless-stopped "$IMAGE"
sudo docker ps --filter name=shield-dashboard
curl -fsS http://127.0.0.1:8090/ui-health
curl -fsS -H 'X-Shield-Dashboard: 1' http://127.0.0.1:8090/proxy/actuator/health
```
The health endpoints should return OK and gateway UP respectively. No Docker port mapping needed; host networking is required by this configuration. If replacing a prior dashboard, pull first, then stop/remove only shield-dashboard before rerunning; never stop or remove the existing gateway container. To roll back, rerun with the prior image tag.

### 6. Open the dashboard from Windows

Keep SSH running in a separate PowerShell window:
```powershell
ssh -i "C:\path\account0-key.pem" -N -L 8090:127.0.0.1:8090 ec2-user@YOUR_GATEWAY_EC2_PUBLIC_IP
```
Open http://127.0.0.1:8090 in your browser. If Windows port 8090 is occupied, use -L 18090:127.0.0.1:8090 and open http://127.0.0.1:18090 instead. No Python, Postman, public UI security-group rule or inbound port 8090 is required. Allow existing authorized SSH only. Each authorized teammate needs their own permitted access (do not share your private key).

For a shared web portal, first implement authentication/authorization; deploy via private VPC access or a protected HTTPS reverse proxy/ALB and revise the loopback binding deliberately. Do not simply publish ports 8090, 8080, or 8761 to the internet.

### 7. Test and configure API contracts

Click Test gateway. Then open Claim Manager → All registered claims → Load claims. Existing verified endpoints:
- POST /api/claim-manager/set_claim (policy_id, claim_description)
- POST /api/claim-manager/get_claim_status (claim_id)
- POST /api/claim-manager/get_claim_status_history (claim_id)
- GET /api/claim-manager/{claim_id}/images
- GET /api/claim-manager/claims

Other four service contracts are not known. In Settings configure exact gateway path, method, request ID key, and response ID/status fields as needed. No guessed endpoints enabled. Policy validation must use a public gateway-routed API, verify matching policy ID and valid response status. Do not expose /internal/**. The Claim Manager also revalidates on the backend. Image upload uses multipart (claim ID and image file keys) and the UI rechecks pending claim and no existing images. Backend must revalidate and enforce the single-image rule. AI query by claim ID can resolve image IDs first. Notification logs only display the service's actual response.

The gateway's /api prefixes must match the services. Claim Manager deployed using aws-standalone cannot register with Eureka and uses mock policy IDs. Review integration prerequisites and change to aws profile only after confirming DB schema, SQS, IAM, Eureka and real Policy Holder availability.

## Troubleshooting

- UI health fails: check docker logs shield-dashboard; docker ps -a; confirm port 8090 unused before start.
- Gateway health fails: check the gateway container, host port 8080, and Nginx proxy.
- Gateway health UP but a route returns 503: check Eureka service registration and VPC routes/security groups for AWS accounts 1–5.
- 404: check controller path and gateway prefix.
- Upload/registration disabled: configure service contracts and verify ID.
- ECR denied: verify AWS account ID, region, role permissions and login.
- Browser cannot connect: check SSH tunnel still running and local port.
- GitHub publish skipped: set AWS_REGION, configure both repository secrets and rerun the workflow.

This source has JavaScript and shell syntax checks and a GitHub CI Docker smoke test against a simulated gateway. Live AWS and full browser test remain to be performed. Only the frontend repository is affected.

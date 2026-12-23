#!/usr/bin/env bash
# Signs a GitHub job in to AWS with its OIDC token, for the steps after it. The repository allows
# only some actions, so this stands in for aws-actions/configure-aws-credentials.
#
#   ROLE=<role ARN> [SECONDS_VALID=3600] infra/aws/oidc.sh
#
# Needs `permissions: id-token: write`. The account id and the credentials are masked in the log.
set -euo pipefail
: "${ROLE:?}" "${ACTIONS_ID_TOKEN_REQUEST_URL:?the job needs id-token: write}"

account=${ROLE#arn:aws:iam::}
echo "::add-mask::${account%%:*}"
token=$(curl -sSf -H "Authorization: bearer $ACTIONS_ID_TOKEN_REQUEST_TOKEN" \
  "$ACTIONS_ID_TOKEN_REQUEST_URL&audience=sts.amazonaws.com" | jq -r .value)
echo "::add-mask::$token"
read -r id secret session < <(aws sts assume-role-with-web-identity --region eu-central-1 \
  --role-arn "$ROLE" --role-session-name github --web-identity-token "$token" \
  --duration-seconds "${SECONDS_VALID:-3600}" \
  --query 'Credentials.[AccessKeyId,SecretAccessKey,SessionToken]' --output text)
for value in "$id" "$secret" "$session"; do echo "::add-mask::$value"; done
{
  echo "AWS_ACCESS_KEY_ID=$id"
  echo "AWS_SECRET_ACCESS_KEY=$secret"
  echo "AWS_SESSION_TOKEN=$session"
  echo "AWS_REGION=eu-central-1"
  echo "AWS_DEFAULT_REGION=eu-central-1"
} >> "$GITHUB_ENV"

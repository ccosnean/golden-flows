#!/bin/sh
# Lets the workflow `deploy` put the public page on Firebase, without a key: Google trusts what GitHub says
# about a workflow of this repository on main. Run it once, signed in with gcloud as an owner of the project.
set -eu

project=goldenflows
# The number of the repository. A name can be given to another one.
repository=1508779875
account="deploy-page@$project.iam.gserviceaccount.com"
number="$(gcloud projects describe "$project" --format='value(projectNumber)')"

gcloud services enable iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com --project "$project"

gcloud iam service-accounts describe "$account" --project "$project" > /dev/null 2>&1 ||
  gcloud iam service-accounts create deploy-page --project "$project" --display-name "Deploys the public page"
for role in roles/firebasehosting.admin roles/serviceusage.serviceUsageViewer; do
  gcloud projects add-iam-policy-binding "$project" --member "serviceAccount:$account" --role "$role" \
    --condition None --quiet > /dev/null
done

gcloud iam workload-identity-pools describe github --location global --project "$project" > /dev/null 2>&1 ||
  gcloud iam workload-identity-pools create github --location global --project "$project" --display-name GitHub
gcloud iam workload-identity-pools providers describe goldenflows --workload-identity-pool github \
  --location global --project "$project" > /dev/null 2>&1 ||
  gcloud iam workload-identity-pools providers create-oidc goldenflows --workload-identity-pool github \
    --location global --project "$project" --issuer-uri https://token.actions.githubusercontent.com \
    --attribute-mapping "google.subject=assertion.sub,attribute.repository_id=assertion.repository_id" \
    --attribute-condition "assertion.repository_id == '$repository' && assertion.ref == 'refs/heads/main'"

gcloud iam service-accounts add-iam-policy-binding "$account" --project "$project" \
  --role roles/iam.workloadIdentityUser --quiet \
  --member "principalSet://iam.googleapis.com/projects/$number/locations/global/workloadIdentityPools/github/attribute.repository_id/$repository" \
  > /dev/null
echo "The workflow can deploy to $project now."

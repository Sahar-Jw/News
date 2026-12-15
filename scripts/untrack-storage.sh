#!/usr/bin/env sh
# OPTIONAL clean-up: stop tracking the ~17 MB of images that were committed in backend/storage/.
#
# Read this first. Nothing in the code references these files by name, but the production database almost certainly does (logo,
# hero and gallery pictures), and the Docker image copies them into a new storage volume / bucket on first start
# (docker-entrypoint.sh and S3_SEED). Once they are not in git, a NEW environment starts without them. So first:
#
#   1. Copy backend/storage/ somewhere safe (an S3 bucket, or a release asset / private archive).
#   2. Make sure every environment that matters already has the files in its own volume or bucket
#      (an existing environment keeps them: the entrypoint never overwrites or removes anything).
#   3. Then run this script from the repository root and commit.
#
# It only stops tracking the files; it does not delete them from your disk. Old commits still contain them: shrinking the
# history needs `git filter-repo --path backend/storage --invert-paths` and a force push, which rewrites every commit hash,
# so do it only when nobody else has clones to lose.
set -eu
cd "$(dirname "$0")/.."
git rm -r --cached --quiet backend/storage
git add backend/storage/.gitkeep
echo "Done. Review with 'git status', then commit: git commit -m 'Stop tracking backend/storage images'"

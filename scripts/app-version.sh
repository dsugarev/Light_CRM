# Sourced by the start and staging scripts before `docker compose up --build`:
# exports APP_VERSION and APP_BUILD from git, which the backend image bakes in
# (System status, /api/v1/system/status, the OpenAPI document).
#   APP_VERSION  the nearest release tag without the "v": 1.6.0
#   APP_BUILD    the commit: ff27cdb, or ff27cdb-dirty with uncommitted changes
# Values already set in the environment win. Without git (e.g. a source archive)
# nothing is set and the image keeps its defaults (0.1.0, dev).
if command -v git >/dev/null 2>&1 && git rev-parse --git-dir >/dev/null 2>&1; then
  if [[ -z "${APP_VERSION:-}" ]]; then
    _crm_tag=$(git describe --tags --match 'v[0-9]*' --abbrev=0 2>/dev/null || true)
    [[ -n "$_crm_tag" ]] && APP_VERSION=${_crm_tag#v}
    unset _crm_tag
  fi
  if [[ -z "${APP_BUILD:-}" ]]; then
    APP_BUILD=$(git rev-parse --short=7 HEAD 2>/dev/null || true)
    if [[ -n "$APP_BUILD" ]] && [[ -n "$(git status --porcelain --untracked-files=no 2>/dev/null)" ]]; then
      APP_BUILD="$APP_BUILD-dirty"
    fi
  fi
fi
export APP_VERSION="${APP_VERSION:-}" APP_BUILD="${APP_BUILD:-}"

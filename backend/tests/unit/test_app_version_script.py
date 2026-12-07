"""scripts/app-version.sh: the version and build System status shows (C-05), from git."""

import os
import shutil
import subprocess
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[3] / "scripts" / "app-version.sh"
GIT = shutil.which("git") or "git"
BASH = shutil.which("bash") or "bash"

pytestmark = pytest.mark.skipif(
    shutil.which("git") is None or shutil.which("bash") is None, reason="needs git and bash"
)


def git(repo: Path, *args: str) -> str:
    done = subprocess.run(  # noqa: S603 - fixed program, test-controlled arguments
        [GIT, "-c", "user.name=Test", "-c", "user.email=test@example.test", *args],
        cwd=repo,
        capture_output=True,
        text=True,
        check=True,
    )
    return done.stdout.strip()


def versions(cwd: Path, **env: str) -> tuple[str, str]:
    clean = {k: v for k, v in os.environ.items() if k not in ("APP_VERSION", "APP_BUILD")}
    done = subprocess.run(  # noqa: S603 - fixed program, test-controlled arguments
        [BASH, "-c", f'source "{SCRIPT}"; printf "%s|%s" "$APP_VERSION" "$APP_BUILD"'],
        cwd=cwd,
        env=clean | env | {"GIT_CEILING_DIRECTORIES": str(cwd.parent)},
        capture_output=True,
        text=True,
        check=True,
    )
    version, build = done.stdout.split("|")
    return version, build


@pytest.fixture
def repo(tmp_path: Path) -> Path:
    path = tmp_path / "repo"
    path.mkdir()
    git(path, "init", "-q")
    (path / "file.txt").write_text("one\n")
    git(path, "add", "file.txt")
    git(path, "commit", "-q", "-m", "first")
    return path


def test_C_05_on_a_release_tag_the_version_is_the_tag(repo: Path) -> None:
    git(repo, "tag", "-a", "v1.6.0", "-m", "v1.6.0")
    assert versions(repo) == ("1.6.0", git(repo, "rev-parse", "--short=7", "HEAD"))


def test_C_05_after_the_tag_the_version_stays_and_the_build_names_the_commit(
    repo: Path,
) -> None:
    git(repo, "tag", "-a", "v1.6.0", "-m", "v1.6.0")
    (repo / "file.txt").write_text("two\n")
    git(repo, "commit", "-q", "-am", "docs")
    assert versions(repo) == ("1.6.0", git(repo, "rev-parse", "--short=7", "HEAD"))


def test_C_05_uncommitted_changes_mark_the_build_dirty(repo: Path) -> None:
    git(repo, "tag", "-a", "v1.6.0", "-m", "v1.6.0")
    (repo / "file.txt").write_text("changed\n")
    version, build = versions(repo)
    assert version == "1.6.0"
    assert build == git(repo, "rev-parse", "--short=7", "HEAD") + "-dirty"


def test_C_05_only_release_tags_count(repo: Path) -> None:
    git(repo, "tag", "-a", "v1.5.0", "-m", "v1.5.0")
    (repo / "file.txt").write_text("two\n")
    git(repo, "commit", "-q", "-am", "next")
    git(repo, "tag", "-a", "staging-ok", "-m", "not a release")
    assert versions(repo)[0] == "1.5.0"


def test_C_05_without_a_tag_only_the_build_is_set(repo: Path) -> None:
    assert versions(repo) == ("", git(repo, "rev-parse", "--short=7", "HEAD"))


def test_C_05_outside_git_nothing_is_set(tmp_path: Path) -> None:
    folder = tmp_path / "archive"
    folder.mkdir()
    assert versions(folder) == ("", "")


def test_C_05_values_from_the_environment_win(repo: Path) -> None:
    git(repo, "tag", "-a", "v1.6.0", "-m", "v1.6.0")
    assert versions(repo, APP_VERSION="2.0.0-rc1", APP_BUILD="ci-42") == ("2.0.0-rc1", "ci-42")

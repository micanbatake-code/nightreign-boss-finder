"""Check Git identity fields without printing their values."""

import os
from pathlib import Path
import re
import subprocess
import sys


APPROVED = b"micanbatake-code <365357380+micanbatake-code@users.noreply.github.com>"
GITHUB = b"GitHub <noreply@github.com>"
DATE = rb" [0-9]+ [+-][0-9]{4}"
OBJECT_ID = re.compile(rb"(?:[0-9a-f]{40}|[0-9a-f]{64})")
GIT_ENV = {**os.environ, "GIT_NO_REPLACE_OBJECTS": "1"}


class IdentityError(Exception):
    """An identity mismatch or an incomplete inspection."""


def git(*args, required=True):
    result = subprocess.run(
        ["git", *args], capture_output=True, env=GIT_ENV, check=required
    )
    return result.stdout.rstrip(b"\n") if result.returncode == 0 else None


def header_identity(headers, field):
    prefix = field + b" "
    entries = [line[len(prefix):] for line in headers if line.startswith(prefix)]
    if len(entries) == 1:
        match = re.fullmatch(rb"([^<>]+ <[^<>]+>)" + DATE, entries[0])
        if match:
            return match[1]
    return None


def check_effective_identity():
    rejected = []
    for role in ("Author", "Committer"):
        value = git("var", f"GIT_{role.upper()}_IDENT", required=False)
        if value is None or not re.fullmatch(re.escape(APPROVED) + DATE, value):
            rejected.append(role)
    if rejected:
        raise IdentityError("Effective identity rejected or unavailable for " + ", ".join(rejected) + ".")


def verified_github_committer(oid):
    query = (
        '.committer.login == "web-flow" and '
        '.commit.verification.verified == true and .commit.verification.reason == "valid"'
    )
    try:
        result = subprocess.run(
            [
                "gh", "api", "--hostname", "github.com",
                f"repos/micanbatake-code/nightreign-boss-finder/commits/{oid}",
                "--jq", query,
            ],
            capture_output=True,
            timeout=15,
            check=True,
        )
    except (OSError, subprocess.SubprocessError):
        return False
    return result.stdout.strip() == b"true"


def check_commit(oid):
    headers = git("cat-file", "commit", oid).partition(b"\n\n")[0].split(b"\n")
    if header_identity(headers, b"author") != APPROVED:
        raise IdentityError(f"Commit {oid}: Author identity rejected.")
    committer = header_identity(headers, b"committer")
    if committer != APPROVED and not (committer == GITHUB and verified_github_committer(oid)):
        raise IdentityError(f"Commit {oid}: Committer identity rejected or unverified.")


def check_tags_and_peel(oid):
    while True:
        object_type = git("cat-file", "-t", oid)
        if object_type != b"tag":
            return oid if object_type == b"commit" else None
        headers = git("cat-file", "tag", oid).partition(b"\n\n")[0].split(b"\n")
        if header_identity(headers, b"tagger") != APPROVED:
            raise IdentityError(f"Tag object {oid}: Tagger identity rejected.")
        target = headers[0].removeprefix(b"object ")
        if not headers[0].startswith(b"object ") or not OBJECT_ID.fullmatch(target):
            raise IdentityError(f"Tag object {oid}: Target could not be inspected.")
        oid = target.decode("ascii")


def ref_updates(lines):
    for line in lines:
        fields = line.split()
        if len(fields) != 4:
            raise IdentityError("Could not read the Git ref updates.")
        _, local_oid, _, remote_oid = fields
        if not OBJECT_ID.fullmatch(local_oid) or not OBJECT_ID.fullmatch(remote_oid):
            raise IdentityError("Could not read the Git object IDs.")
        if local_oid.strip(b"0"):
            yield local_oid.decode("ascii"), remote_oid.decode("ascii")


def check_push(lines):
    updates = list(ref_updates(lines))
    if not updates:
        return
    grafts_path = os.environ.get("GIT_GRAFT_FILE") or os.fsdecode(
        git("rev-parse", "--git-path", "info/grafts")
    )
    grafts = Path(grafts_path)
    shallow = git("rev-parse", "--is-shallow-repository") != b"false"
    if shallow or (grafts.exists() and grafts.stat().st_size):
        raise IdentityError("A complete, ungrafted Git history is required to inspect a push.")

    checked = set()
    for local_oid, remote_oid in updates:
        tip = check_tags_and_peel(local_oid)
        if tip is None:
            continue
        old_tip = git("rev-parse", "--verify", f"{remote_oid}^{{commit}}", required=False)
        revision = f"{old_tip.decode('ascii')}..{tip}" if old_tip else tip
        for oid in git("rev-list", revision).decode("ascii").splitlines():
            if oid not in checked:
                check_commit(oid)
                checked.add(oid)


if __name__ == "__main__":
    try:
        if sys.argv[1] == "pre-commit":
            check_effective_identity()
        elif sys.argv[1] == "pre-push":
            check_push(sys.stdin.buffer)
        else:
            raise IdentityError("Unknown Git hook.")
    except IdentityError as error:
        print(f"Commit identity: {error}", file=sys.stderr)
        raise SystemExit(1) from None
    except (OSError, subprocess.SubprocessError):
        print("Commit identity: Git inspection failed. Operation stopped.", file=sys.stderr)
        raise SystemExit(1) from None

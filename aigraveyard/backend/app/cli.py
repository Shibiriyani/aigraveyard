"""Admin commands.

    python -m app.cli create-workspace   # persistent workspace with sample data; prints its token
    python -m app.cli purge-expired      # delete expired demo workspaces
"""
import sys

from app.db.session import get_session
from app.services import workspaces


def main() -> None:
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    gen = get_session()
    s = next(gen)
    if cmd == "create-workspace":
        org, token = workspaces.create_demo(s)
        org.expires_at = None            # persistent: does not expire
        print(f"Workspace {org.id} created. Token (store it safely, shown once):\n{token}")
    elif cmd == "purge-expired":
        print(f"Purged {workspaces.purge_expired(s)} expired workspace(s).")
    else:
        print(__doc__)
        return
    try:
        next(gen)
    except StopIteration:
        pass


if __name__ == "__main__":
    main()

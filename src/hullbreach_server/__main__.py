import argparse
import sys

from dotenv import load_dotenv

from hullbreach_ops.cli import COMMANDS as OPS_COMMANDS
from hullbreach_ops.cli import add_ops_commands, run_ops
from hullbreach_server.app import App, AppConfig


def _build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        prog="hullbreach_server", description="Project Hullbreach platform API"
    )
    p.add_argument("--host", help="bind address (default: 127.0.0.1)")
    p.add_argument("--port", type=int, help="bind port (default: 8000)")
    sub = p.add_subparsers(dest="command")
    db_p = sub.add_parser("db", help="database maintenance")
    db_sub = db_p.add_subparsers(dest="db_command", required=True)
    db_sub.add_parser("upgrade", help="run pending Alembic migrations")
    db_sub.add_parser("seed", help="load catalog items and the first admin")
    add_ops_commands(sub)
    return p


def _load_config(args: argparse.Namespace) -> AppConfig:
    """Resolve the AppConfig, or print the problem to stderr and exit non-zero."""
    result = AppConfig.from_external(args)
    if result.is_err:
        print(f"configuration error: {result.danger_err}", file=sys.stderr)
        sys.exit(1)
    return result.danger_ok


def _db_upgrade(args: argparse.Namespace) -> None:
    """Run every pending Alembic migration up to head (`db upgrade`)."""
    from hullbreach_server.db.migrate import upgrade_to_head

    cfg = _load_config(args)
    print("running alembic upgrade head", file=sys.stderr)
    result = upgrade_to_head(cfg.database_url)
    if result.is_err:
        print(f"db upgrade failed: {result.danger_err}", file=sys.stderr)
        sys.exit(1)


def _db_seed(args: argparse.Namespace) -> None:
    """Load the catalog items and the first admin account (`db seed`)."""
    from hullbreach_server.db import dispose_engine, get_sessionmaker, init_engine
    from hullbreach_server.db.seed import seed

    cfg = _load_config(args)
    init_engine(cfg.database_url)
    session = get_sessionmaker()()
    try:
        result = seed(session)
    finally:
        session.close()
        dispose_engine()
    if result.is_err:
        print(f"db seed failed: {result.danger_err}", file=sys.stderr)
        sys.exit(1)
    print("db seed completed", file=sys.stderr)


# frob:tests tests/unit/test_main.py::test_main_prints_help_and_exits_cleanly
# frob:tests tests/unit/test_main.py::test_main_runs_operator_commands
# frob:doc docs/index.md#public-api
def main() -> None:
    """Console entry point: run an operator or db command, else the server."""
    load_dotenv()
    args = _build_parser().parse_args()
    if args.command in OPS_COMMANDS:
        sys.exit(run_ops(args))
    if args.command == "db":
        if args.db_command == "upgrade":
            _db_upgrade(args)
        elif args.db_command == "seed":
            _db_seed(args)
        return
    App(_load_config(args))()


if __name__ == "__main__":
    main()

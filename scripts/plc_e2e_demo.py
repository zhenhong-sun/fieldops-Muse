"""End-to-end demo: simulated PLC -> read-only monitor -> auto diagnosis
-> human confirmation -> controlled command dispatch -> audit log.

Run from the project root:
    python scripts/plc_e2e_demo.py
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.config import DATA_DIR  # noqa: E402
from app.data_loader import load_corpus  # noqa: E402
from app.plc.monitor import MonitorService  # noqa: E402
from app.plc.simulator import SimulatedPLC  # noqa: E402

PORT = 15099


def main() -> None:
    plc = SimulatedPLC(DATA_DIR, port=PORT)
    plc.start()
    print(f"[1] simulated PLC up on 127.0.0.1:{PORT}, scenario=normal")

    monitor = MonitorService(load_corpus(DATA_DIR), DATA_DIR, port=PORT)
    poll = monitor.poll_once()
    print(f"[2] baseline poll (read-only): active_alarms={poll['active_alarms']}")

    plc.set_scenario("pump_overload")
    print("[3] fault triggered on simulator: pump_overload "
          "(CHWP01_CURR=98A, TRIP=1, ALM-001)")
    poll = monitor.poll_once()
    print(f"[4] poll detected new_alarms={poll['new_alarms']}, "
          f"actions_created={poll['actions_created']}")

    action = monitor.actions[poll["actions_created"][0]]
    print(f"[5] auto diagnosis: top_cause={action['top_cause']!r} "
          f"confidence={action['top_confidence']:.0%} "
          f"citations={action['citations']}")
    print(f"    work order {action['work_order_id']}, suggested command "
          f"{action['suggested_command']} (status={action['status']})")
    print(f"[6] command register before confirmation: {plc.read_command()} "
          "(0 = nothing dispatched)")

    confirmed = monitor.confirm_action(action["id"], operator="Sun (demo)")
    print(f"[7] confirmed by {confirmed['confirmed_by']}: dispatched "
          f"{confirmed['dispatched']}")
    print(f"[8] command register after confirmation: {plc.read_command()}, "
          f"PLC ack echo: {plc.acknowledge_command()}")
    print("[9] audit log:")
    for entry in monitor.audit:
        print(f"    {entry}")


if __name__ == "__main__":
    main()

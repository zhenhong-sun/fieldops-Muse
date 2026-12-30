# PLC Integration — Read-Only Monitoring + Human-Confirmed Commands

FieldOps Copilot implements the first two steps of PLC integration, verified
end-to-end against a **simulated PLC** (local Modbus TCP server). It has
never been connected to real plant equipment, and no company PLC program,
tag export, or site data was used — the point list is the synthetic
`data/io_list.csv`.

```
Simulated PLC (Modbus TCP, pymodbus)
  holding registers: 0-43 IO points · 100-136 alarm flags · 200 command
        │  read-only polls (function code 3 only)
        ▼
ReadOnlyModbusConnector  ── alarm rising edge ──►  diagnosis + work order
        │                                              │
        │                                    pending action queue
        │                                              │ named operator
        │                                              │ confirms / rejects
        ▼                                              ▼
   event log                              CommandChannel (whitelist:
                                          registers 200/201 only)
                                                       │
                                                       ▼
                                          command register + audit log
```

## Step 1 — Read-only monitoring (implemented)

- `app/plc/simulator.py` — simulated PLC. Exposes all 44 synthetic IO
  points and 37 alarm flags as holding registers; fault scenarios:
  `pump_overload`, `ahu_valve_stuck`, `filter_clogged`, `basin_low`,
  `normal`.
- `app/plc/connector.py` — `ReadOnlyModbusConnector`. It exposes **only**
  read operations; there is no write method and the raw client is never
  handed out, so the monitoring path cannot write to a controller even by
  accident (enforced by `tests/test_plc.py::test_readonly_connector_has_no_write_path`).
- `app/plc/monitor.py` — polls on an interval (or on demand), detects alarm
  rising edges, runs the existing cited diagnosis engine, generates the
  bilingual work order, records an event, and queues a *suggested* action.
  Re-polling an already-active alarm does not duplicate actions.

## Step 2 — Semi-automatic, human-confirmed commands (implemented)

- Every suggested command lands in a pending queue
  (`GET /api/plc/actions`). **Unconfirmed actions are never dispatched**
  (tested).
- A named operator confirms or rejects
  (`POST /api/plc/actions/{id}/confirm|reject`, operator name required).
- Only then does `app/plc/command_channel.py` write — and it can write
  **only** the command register (200) and its sequence register (201),
  with command codes from a fixed allowed set. Any other address or code
  raises `PermissionError` in code (tested). Commands are *requests* to
  the PLC program (e.g. `REQUEST_STOP_CHWP01`); the PLC's own interlocks
  remain free to reject them.
- Every suggestion, confirmation/dispatch and rejection is audit-logged
  (who / when / what command / sequence), in memory, via
  `GET /api/plc/audit`, and optionally appended as JSONL to
  `FIELDOPS_PLC_AUDIT_LOG`.
- The web UI (`static/index.html`, PLC panel) shows pending actions with
  Confirm/Reject buttons and the audit log. Full automatic control
  (step 3) is deliberately **not** implemented.

Verify it yourself:

```bash
pip install -r requirements.txt
python scripts/plc_e2e_demo.py   # simulator -> fault -> diagnosis -> confirm -> dispatch -> audit
uvicorn app.main:app --port 8000 # then use the PLC panel in the web UI
pytest tests/test_plc.py -q
```

## Connecting a real PLC (what changes, and what must not)

The connector boundary is the only part that changes per protocol. The
monitor, diagnosis, confirmation queue, whitelist and audit stay identical.

### Modbus TCP (implemented path)
1. On the PLC, enable the Modbus TCP server (port 502) in the engineering
   software and publish a dedicated register block for monitoring — do not
   expose the whole memory map.
2. Build the point-mapping table from the site IO list (below) and load it
   as the connector's register map; scale analog values (here ×10) or use
   float32 register pairs for wider ranges.
3. Point `FIELDOPS_PLC_HOST/PORT` at the PLC (or, better, at a gateway /
   historian that republishes read-only data).
4. The command register must be a tag the PLC program explicitly reads as
   a *request* and validates against its interlocks — never a direct
   output coil.

### OPC UA
1. Enable the PLC's OPC UA server (e.g. Siemens S7-1200/1500, Beckhoff,
   Omron NX), create a **read-only user** with access limited to the
   monitoring namespace, and use certificate-based security
   (SignAndEncrypt), never anonymous access on a plant network.
2. Swap the connector implementation for an OPC UA client (e.g. `asyncua`)
   subscribing to the mapped nodes; subscriptions replace polling and give
   timestamped quality flags — treat Bad/Uncertain quality as "no data",
   never as a value.
3. Commands, if ever enabled, go through a separate writable node with its
   own role, still behind the same human-confirmation queue and audit.

### EtherNet/IP
1. For Allen-Bradley Logix controllers, read tags via CIP (e.g. `pycomm3`)
   using a controller-scoped tag list created for monitoring; prefer a
   data concentrator / FactoryTalk Historian or an edge gateway that
   republishes tags read-only over OPC UA/Modbus so the copilot never
   talks CIP directly to a safety-relevant controller.
2. Never write to output tags or force IO from this system. The only
   writable target is a dedicated "copilot request" tag consumed and
   validated by the PLC program.

### Point-mapping table (how to build it)
One row per point, exported from the IO list / PLC tag database and
reviewed with the site engineer:

| Field | Example | Notes |
|---|---|---|
| tag | `CHWP01_CURR` | site tag name, unchanged |
| equipment | `CHWP-01` | groups points for diagnosis |
| protocol address | holding register 2 / OPC UA node id / CIP tag | from the PLC export |
| data type & scaling | uint16 ×0.1 A | engineering units in the copilot |
| normal range / alarm limit | 62–78 A / > 92 A | from IO list; drives symptom text |
| access | read-only / command-request | command rows are the whitelist |

`app/plc/mapping.py` is exactly this table for the synthetic plant.

### Network & account safety boundary
- **Segmentation:** copilot host sits in a DMZ / Level 3.5-style zone;
  firewall allows only the PLC protocol port, only from the copilot host,
  only to the PLC/gateway. No internet exposure, no inbound connections
  to the PLC network.
- **Read-only first:** monitoring credentials/registers must be read-only
  at the PLC side too (OPC UA role, Modbus register block, gateway
  republishing), so even a compromised copilot cannot write.
- **Write path is separate and minimal:** one command-request tag,
  whitelisted in code, human-confirmed per action, audit-logged, and
  validated again by PLC interlocks. No forcing outputs, no bypassing
  interlocks, no automatic restart — ever, from this system.
- **Licence/confidentiality:** only connect with the asset owner's written
  authorisation, using their exported tag list. Do not copy PLC programs
  or use one client's data to demo to another.
- **Failure behaviour:** comms loss = stale-data banner and no new
  suggestions; the plant must be fully operable with the copilot switched
  off. The copilot is decision support, not part of the control loop.

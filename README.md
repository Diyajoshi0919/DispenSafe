# DispenSafe

Digital bill verification for the NIT Jalandhar campus dispensary.
The pharmacy bill reaches the OPD the moment it is printed; the OPD approves it,
the student confirms it on their phone by scanning a QR code, and the pharmacy hands over the medicines.

## Folders

| Folder | What it is |
|---|---|
| `server/` | FastAPI server, SQLite database, API |
| `print_agent/` | Runs on the pharmacy PC; captures bills printed to "Verify Printer" |
| `dashboards/` | Web pages: home, staff login, OPD, pharmacy, student login and dashboard, confirm page |
| `tests/` | Automated tests (`python -m pytest tests`) |
| `docs/` | API, database, printer setup, staff accounts |

## Run locally

Server (terminal 1):
```
cd server
pip install -r requirements.txt
python -m uvicorn app:app --host 0.0.0.0 --port 8000
```
Open http://localhost:8000. API docs at http://localhost:8000/docs.
Sample staff logins: `opd`, `pharmacy`, `admin`, password `change-me` (development only).

Print agent (terminal 2):
```
cd print_agent
python agent.py
```

Send a test bill (terminal 3):
```
cd print_agent
python send_test_bill.py 21103045
```

## Tests
```
pip install -r server/requirements-dev.txt
python -m pytest tests
```

## Status

- [x] Home page
- [x] Database and API (Phase 1)
- [x] Print agent (Phase 2)
- [x] Staff login (Phase 3)
- [x] OPD dashboard (Phase 4)
- [x] Pharmacy dashboard and QR (Phase 5)
- [x] Student confirm page (Phase 6, part 1)
- [x] Student login and dashboard (Phase 6, part 2)

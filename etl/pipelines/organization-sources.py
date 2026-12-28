"""Stream annual Tutkihankintoja records and the PRH company archive with the standard library."""
import csv
import json
import re
import sys
import zipfile
from collections import defaultdict
from datetime import date
from decimal import Decimal
from pathlib import Path

CACHE = Path(__file__).resolve().parents[1] / "cache"


def save(path, data):
    pending = path.with_suffix(".tmp")
    with pending.open("w", encoding="utf-8") as output:
        json.dump(data, output, ensure_ascii=False, separators=(",", ":"))
    pending.replace(path)


def procurement(file, year):
    amounts = defaultdict(int)
    names = {}
    start, end = "9999", ""
    lines = 0
    with file.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.reader(stream, delimiter=";")
        header = next(reader)
        indexes = [header.index(field) for field in ("sektori", "tositepvm", "toimittaja_y_tunnus",
                                                      "toimittaja_nimi", "hankintayksikko", "tiliointisumma")]
        for row in reader:
            if not row:
                continue
            if len(row) != len(header):
                raise ValueError(f"{year} malformed CSV row at {reader.line_num}")
            sector, day, supplier, name, buyer, raw = (row[i].strip() for i in indexes)
            if sector != "Valtio":
                continue
            if not day.startswith(year + "-"):
                raise ValueError(f"Unexpected date {day} in {year}")
            start, end = min(start, day), max(end, day)
            lines += 1
            if not supplier or not buyer:
                continue
            value = Decimal(raw.replace(",", ".")) * 100
            if value != value.to_integral_value():
                raise ValueError(f"Fractional cent on line {reader.line_num}")
            amounts[supplier, buyer] += int(value)
            if name:
                names[supplier] = name
    if not amounts:
        raise ValueError("No state invoices")
    return {"start": start, "end": end, "lines": lines,
            "rows": [[key, names.get(key, ""), buyer, cents] for (key, buyer), cents in sorted(amounts.items())]}


def records(stream):
    # JSON array, potentially larger than available RAM. Decode one object at a time.
    import io
    reader = io.TextIOWrapper(stream, encoding="utf-8-sig")
    decoder = json.JSONDecoder()
    buf, expecting = "", "["
    while True:
        chunk = reader.read(1024 * 1024)
        buf += chunk
        pos = 0
        while pos < len(buf):
            if buf[pos].isspace():
                pos += 1
                continue
            if expecting == "," and buf[pos] == "]":
                if buf[pos+1:].strip() or reader.read().strip():
                    raise ValueError("Unexpected content after company array")
                return
            if expecting:
                if buf[pos] != expecting:
                    raise ValueError("Unexpected company array separator")
                pos += 1
                expecting = ""
                continue
            try:
                item, pos = decoder.raw_decode(buf, pos)
            except json.JSONDecodeError:
                break
            yield item
            expecting = ","
        buf = buf[pos:]
        if not chunk or len(buf) > 16000000:
            raise ValueError("Incomplete company record")


def companies(ids):
    matches = {}
    with zipfile.ZipFile(CACHE / "ytj.zip") as archive:
        [filename] = [f for f in archive.namelist() if re.fullmatch(r"data_\d{8}\.json", f)]
        stamp = date.fromisoformat(filename[5:13]).isoformat()
        with archive.open(filename) as stream:
            for company in records(stream):
                key = company["businessId"]["value"]
                if key not in ids:
                    continue
                names = [row for row in company.get("names") or [] if row["type"] == "1" and not row.get("endDate")]
                line = company.get("mainBusinessLine") or {}
                matches[key] = {
                    "name": names[0]["name"] if len(names) == 1 else None,
                    "industry_code": line.get("type"),
                    "industry_name": next((d["description"] for d in line.get("descriptions") or []
                                           if d["languageCode"] == "1"), None),
                    "register_status": company.get("tradeRegisterStatus")
                }
    if not matches:
        raise ValueError("No companies matched")
    return {"date": stamp, "matches": matches}


if __name__ == "__main__":
    if sys.argv[1] == "companies":
        data = companies(set(json.load(sys.stdin)))
        save(CACHE / "ytj.json", data)
        print("PRH", data["date"], len(data["matches"]))
    else:
        for period in sys.argv[1:]:
            source = CACHE / "procurement" / f"th_data_{period}.csv"
            data = procurement(source, period)
            save(source.with_suffix(".json"), data)
            print(period, data["start"], data["end"], data["lines"], len(data["rows"]), flush=True)

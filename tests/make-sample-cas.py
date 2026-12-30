"""Makes public/files/sample-cas.pdf: a made-up, password-protected statement for demos and tests.

Laid out like a detailed CAMS + KFintech statement, with invented funds and an invented investor.
Run: pip install reportlab && python3 tests/make-sample-cas.py
"""
from datetime import date
from reportlab.lib.pagesizes import A4
from reportlab.lib.pdfencrypt import StandardEncryption
from reportlab.pdfgen import canvas

OUT, PASSWORD = "public/files/sample-cas.pdf", "ABCDE1234F"
AS_OF = "30-Nov-2026"
# code, name, isin, monthly amount, first year, months, first price, monthly growth
FUNDS = [
    ("DM01G", "Demo Large Cap Fund - Regular Plan - Growth", "INF000D01011", 10000, 2021, 60, 40.0, 0.0090),
    ("DM02G", "Demo Bluechip Fund - Regular Plan - Growth", "INF000D01029", 5000, 2022, 48, 55.0, 0.0080),
    ("DM03G", "Demo Mid Cap Fund - Regular Plan - Growth", "INF000D01037", 8000, 2021, 60, 30.0, 0.0125),
    ("DM04G", "Demo Flexi Cap Fund with a Deliberately Long Scheme Name to Wrap", "INF000D01045", 6000, 2023, 36, 25.0, 0.0100),
    ("DM05G", "Demo Short Duration Debt Fund - Regular Plan - Growth", "INF000D01052", 4000, 2022, 48, 20.0, 0.0055),
    ("DM06G", "Demo Gold Savings Fund - Regular Plan - Growth", "INF000D01060", 2000, 2023, 36, 15.0, 0.0110),
]
MON = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()
money = lambda v, d=2: f"{v:,.{d}f}" if v >= 0 else f"({-v:,.{d}f})"

c = canvas.Canvas(OUT, pagesize=A4, encrypt=StandardEncryption(PASSWORD, strength=128), invariant=1)
c.setTitle("Sample statement (made up)")
y = 0
def page():
    global y
    if y: c.showPage()
    c.setFont("Helvetica-Bold", 9); c.drawString(40, 810, "SAMPLE - MADE UP FOR DEMONSTRATION - NOT A REAL STATEMENT")
    y = 790
def row(*cells, size=8, gap=12):
    global y
    if y < 50: page()
    c.setFont("Helvetica", size)
    for x, s, right in cells: (c.drawRightString if right else c.drawString)(x, y, s)
    y -= gap
left = lambda s, x=40: (x, s, False)
right = lambda s, x: (x, s, True)

ledger = []
for code, name, isin, sip, start, months, price, growth in FUNDS:
    units, cost, rows = 0.0, 0.0, []
    for m in range(months):
        yr, mo = start + (11 + m) // 12, (11 + m) % 12
        nav = price * (1 + growth) ** m
        bought = round(sip / nav, 3); units = round(units + bought, 3); cost += sip
        rows.append((f"05-{MON[mo]}-{yr}", "Purchase - Systematic Investment", sip, bought, nav, units))
    if code == "DM01G":  # one withdrawal
        sold = 200.0; units = round(units - sold, 3); cost -= 9000
        rows.append((f"20-Nov-2026", "Redemption", -round(sold * nav, 2), -sold, nav, units))
    nav = round(nav, 4)
    ledger.append((code, name, isin, rows, units, cost, nav, round(units * nav, 2)))

page()
row(left("Consolidated Account Statement"), size=12, gap=16)
row(left("01-Jan-2020 To 30-Nov-2026"))
row(left("Email Id: sample@example.com")); row(left("Sample Investor")); row(left("1 Example Street, Surat 395007"), gap=20)
row(left("PORTFOLIO SUMMARY"), size=9)
row(left("Mutual Fund"), right("Cost Value (INR)", 400), right("Market Value (INR)", 520))
row(left("Demo Mutual Fund"), right(money(sum(f[5] for f in ledger)), 400), right(money(sum(f[7] for f in ledger)), 520))
row(left("Total"), right(money(sum(f[5] for f in ledger)), 400), right(money(sum(f[7] for f in ledger)), 520), gap=24)
for i, (code, name, isin, rows, units, cost, nav, value) in enumerate(ledger):
    row(left(f"Folio No: 1000{i} / 00"), left("PAN: ABCDE1234F KYC: OK", 300))
    if "Wrap" in name:
        row(left(f"{code}-{name}")); row(left(f"Regular Plan - Growth - ISIN: {isin}(Advisor: ARN-000000)"), left("Registrar : CAMS", 440))
    else:
        row(left(f"{code}-{name} - ISIN: {isin}(Advisor: ARN-000000)"), left("Registrar : CAMS", 440))
    row(left("Opening Unit Balance: 0.000"))
    for d, what, amt, u, p, bal in rows:
        row(left(d), left(what, 100), right(money(amt), 330), right(money(u, 3), 400), right(money(p, 4), 460), right(money(bal, 3), 540))
        if amt > 0: row(left(d), left("*** Stamp Duty ***", 100), right(money(amt * 0.00005), 330))
    row(left(f"Closing Unit Balance: {money(units, 3)}"), left(f"NAV on {AS_OF}: INR {money(nav, 4)}", 180), left(f"Total Cost Value: {money(cost)}", 320), left(f"Market Value on {AS_OF}: INR {money(value)}", 430), size=6, gap=24)
c.save()
print(sum(f[5] for f in ledger), sum(f[7] for f in ledger), sum(len(f[3]) for f in ledger))

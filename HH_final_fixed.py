# -*- coding: utf-8 -*-
import os
import sqlite3
from datetime import datetime, date
import tkinter as tk
from tkinter import ttk, messagebox, filedialog

DB_FILE = "drivers_weekly.db"


def اليوم():
    return date.today().isoformat()


def رقم(x: str) -> float:
    x = (x or "").strip().replace(",", "")
    try:
        return float(x) if x else 0.0
    except:
        return 0.0


def fmt(v: float) -> str:
    try:
        return f"{float(v):,.2f}"
    except:
        return str(v)


class DB:
    def __init__(self, path=DB_FILE):
        self.conn = sqlite3.connect(path)
        self.conn.execute("PRAGMA foreign_keys=ON;")
        self.init_schema()

    def init_schema(self):
        cur = self.conn.cursor()

        cur.execute("""
        CREATE TABLE IF NOT EXISTS drivers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            phone TEXT DEFAULT '',
            bank_name TEXT DEFAULT 'مصرف الراجحي',
            account_name TEXT DEFAULT '',
            iban TEXT DEFAULT '',
            created_at TEXT NOT NULL
        );
        """)

        cur.execute("""
        CREATE TABLE IF NOT EXISTS weeks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            driver_id INTEGER NOT NULL,
            week_id TEXT NOT NULL,
            week_no INTEGER NOT NULL,
            year INTEGER NOT NULL,
            start_date TEXT NOT NULL,
            end_date TEXT NOT NULL,
            note TEXT DEFAULT '',
            created_at TEXT NOT NULL,
            UNIQUE(driver_id, week_id),
            FOREIGN KEY(driver_id) REFERENCES drivers(id) ON DELETE CASCADE
        );
        """)

        cur.execute("""
        CREATE TABLE IF NOT EXISTS trips (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            week_fk INTEGER NOT NULL,
            trip_date TEXT NOT NULL,
            area TEXT NOT NULL,
            amount REAL NOT NULL CHECK(amount >= 0),
            bayan_no TEXT NOT NULL,
            container_no TEXT NOT NULL,
            client TEXT NOT NULL,
            note TEXT DEFAULT '',
            created_at TEXT NOT NULL,
            FOREIGN KEY(week_fk) REFERENCES weeks(id) ON DELETE CASCADE
        );
        """)

        cur.execute("""
        CREATE TABLE IF NOT EXISTS diesel_payments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            week_fk INTEGER NOT NULL,
            pay_date TEXT NOT NULL,
            amount REAL NOT NULL CHECK(amount >= 0),
            note TEXT DEFAULT '',
            created_at TEXT NOT NULL,
            FOREIGN KEY(week_fk) REFERENCES weeks(id) ON DELETE CASCADE
        );
        """)

        cur.execute("""
        CREATE TABLE IF NOT EXISTS deductions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            week_fk INTEGER NOT NULL,
            ded_date TEXT NOT NULL,
            title TEXT NOT NULL,
            amount REAL NOT NULL CHECK(amount >= 0),
            note TEXT DEFAULT '',
            created_at TEXT NOT NULL,
            FOREIGN KEY(week_fk) REFERENCES weeks(id) ON DELETE CASCADE
        );
        """)

        cur.execute("""
        CREATE TABLE IF NOT EXISTS transfers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            week_fk INTEGER NOT NULL,
            tr_date TEXT NOT NULL,
            amount REAL NOT NULL CHECK(amount >= 0),
            note TEXT DEFAULT '',
            created_at TEXT NOT NULL,
            created_at2 TEXT DEFAULT '',
            FOREIGN KEY(week_fk) REFERENCES weeks(id) ON DELETE CASCADE
        );
        """)

        cur.execute("CREATE INDEX IF NOT EXISTS idx_trips_week ON trips(week_fk);")
        cur.execute("CREATE INDEX IF NOT EXISTS idx_diesel_week ON diesel_payments(week_fk);")
        cur.execute("CREATE INDEX IF NOT EXISTS idx_ded_week ON deductions(week_fk);")
        cur.execute("CREATE INDEX IF NOT EXISTS idx_tr_week ON transfers(week_fk);")
        self.conn.commit()

    # ---------- Drivers ----------
    def list_drivers(self, q=""):
        q = (q or "").strip()
        cur = self.conn.cursor()
        if q:
            cur.execute("""
                SELECT id, name, phone, bank_name, account_name, iban
                FROM drivers
                WHERE name LIKE ? OR phone LIKE ? OR iban LIKE ?
                ORDER BY name COLLATE NOCASE
            """, (f"%{q}%", f"%{q}%", f"%{q}%"))
        else:
            cur.execute("""
                SELECT id, name, phone, bank_name, account_name, iban
                FROM drivers
                ORDER BY name COLLATE NOCASE
            """)
        return cur.fetchall()

    def list_drivers_min(self):
        cur = self.conn.cursor()
        cur.execute("SELECT id, name FROM drivers ORDER BY name COLLATE NOCASE")
        return cur.fetchall()

    def get_driver(self, driver_id):
        cur = self.conn.cursor()
        cur.execute("""
            SELECT id, name, phone, bank_name, account_name, iban
            FROM drivers WHERE id=?
        """, (driver_id,))
        return cur.fetchone()

    def upsert_driver(self, driver_id, name, phone, bank_name, account_name, iban):
        if driver_id is None:
            self.conn.execute("""
                INSERT INTO drivers(name, phone, bank_name, account_name, iban, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
            """, (name.strip(), phone.strip(), bank_name.strip(), account_name.strip(), iban.strip(),
                  datetime.now().isoformat(timespec="seconds")))
        else:
            self.conn.execute("""
                UPDATE drivers SET name=?, phone=?, bank_name=?, account_name=?, iban=?
                WHERE id=?
            """, (name.strip(), phone.strip(), bank_name.strip(), account_name.strip(), iban.strip(), driver_id))
        self.conn.commit()

    def delete_driver(self, driver_id):
        self.conn.execute("DELETE FROM drivers WHERE id=?", (driver_id,))
        self.conn.commit()

    # ---------- Weeks ----------
    def ensure_week_manual(self, driver_id: int, start_str: str, end_str: str):
        start_d = datetime.strptime(start_str, "%Y-%m-%d").date()
        end_d = datetime.strptime(end_str, "%Y-%m-%d").date()
        if end_d < start_d:
            raise ValueError("نهاية الأسبوع لازم تكون بعد البداية أو تساويها")

        wk_id = f"{start_str} -> {end_str}"
        y, w, _ = start_d.isocalendar()

        cur = self.conn.cursor()
        cur.execute("SELECT id FROM weeks WHERE driver_id=? AND week_id=?", (driver_id, wk_id))
        row = cur.fetchone()
        if row:
            return int(row[0])

        cur.execute("""
            INSERT INTO weeks(driver_id, week_id, week_no, year, start_date, end_date, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        """, (driver_id, wk_id, int(w), int(y), start_str, end_str,
              datetime.now().isoformat(timespec="seconds")))
        self.conn.commit()
        return int(cur.lastrowid)

    def list_weeks(self, driver_id):
        cur = self.conn.cursor()
        cur.execute("""
            SELECT id, week_id, week_no, year, start_date, end_date
            FROM weeks
            WHERE driver_id=?
            ORDER BY year DESC, week_no DESC, start_date DESC
        """, (driver_id,))
        return cur.fetchall()

    def list_all_weeks(self):
        cur = self.conn.cursor()
        cur.execute("""
            SELECT w.id, w.driver_id, d.name, w.week_id, w.start_date, w.end_date
            FROM weeks w
            JOIN drivers d ON d.id = w.driver_id
            ORDER BY w.end_date DESC, d.name COLLATE NOCASE
        """)
        return cur.fetchall()

    def list_unique_week_ranges(self):
        cur = self.conn.cursor()
        cur.execute("""
            SELECT start_date, end_date
            FROM weeks
            GROUP BY start_date, end_date
            ORDER BY end_date DESC, start_date DESC
        """)
        return cur.fetchall()

    def week_ids_by_range(self, start_date: str, end_date: str):
        cur = self.conn.cursor()
        cur.execute("""
            SELECT w.id, w.driver_id
            FROM weeks w
            WHERE w.start_date=? AND w.end_date=?
            ORDER BY w.driver_id
        """, (start_date, end_date))
        return cur.fetchall()

    def get_week(self, week_fk):
        cur = self.conn.cursor()
        cur.execute("""
            SELECT id, driver_id, week_id, week_no, year, start_date, end_date
            FROM weeks WHERE id=?
        """, (week_fk,))
        return cur.fetchone()

    def delete_week(self, week_fk: int):
        self.conn.execute("DELETE FROM weeks WHERE id=?", (week_fk,))
        self.conn.commit()

    def update_week_manual_range(self, week_fk: int, driver_id: int, start_str: str, end_str: str):
        start_d = datetime.strptime(start_str, "%Y-%m-%d").date()
        end_d = datetime.strptime(end_str, "%Y-%m-%d").date()
        if end_d < start_d:
            raise ValueError("نهاية الأسبوع لازم تكون بعد البداية أو تساويها")

        wk_id = f"{start_str} -> {end_str}"
        y, w, _ = start_d.isocalendar()

        cur = self.conn.cursor()
        cur.execute("""
            SELECT id FROM weeks
            WHERE driver_id=? AND week_id=? AND id<>?
            LIMIT 1
        """, (driver_id, wk_id, week_fk))
        if cur.fetchone():
            raise ValueError("يوجد أسبوع بنفس المدى لهذا السائق")

        self.conn.execute("""
            UPDATE weeks
            SET week_id=?, week_no=?, year=?, start_date=?, end_date=?
            WHERE id=? AND driver_id=?
        """, (wk_id, int(w), int(y), start_str, end_str, week_fk, driver_id))
        self.conn.commit()

    # ---------- Trips ----------
    def add_trip(self, week_fk, trip_date, area, amount, bayan_no, container_no, client, note=""):
        self.conn.execute("""
            INSERT INTO trips(week_fk, trip_date, area, amount, bayan_no, container_no, client, note, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (week_fk, trip_date, area.strip(), float(amount), bayan_no.strip(),
              container_no.strip(), client.strip(), note.strip(),
              datetime.now().isoformat(timespec="seconds")))
        self.conn.commit()

    def update_trip(self, trip_id, trip_date, area, amount, bayan_no, container_no, client, note=""):
        self.conn.execute("""
            UPDATE trips
            SET trip_date=?, area=?, amount=?, bayan_no=?, container_no=?, client=?, note=?
            WHERE id=?
        """, (trip_date, area.strip(), float(amount), bayan_no.strip(),
              container_no.strip(), client.strip(), note.strip(), trip_id))
        self.conn.commit()

    def get_trip(self, trip_id):
        cur = self.conn.cursor()
        cur.execute("""
            SELECT id, week_fk, trip_date, area, amount, bayan_no, container_no, client, note
            FROM trips WHERE id=?
        """, (trip_id,))
        return cur.fetchone()

    def list_trips(self, week_fk):
        cur = self.conn.cursor()
        cur.execute("""
            SELECT id, trip_date, area, amount, bayan_no, container_no, client
            FROM trips
            WHERE week_fk=?
            ORDER BY trip_date ASC, id ASC
        """, (week_fk,))
        return cur.fetchall()

    def delete_trip(self, trip_id):
        self.conn.execute("DELETE FROM trips WHERE id=?", (trip_id,))
        self.conn.commit()

    # ---------- Diesel ----------
    def add_diesel(self, week_fk, pay_date, amount, note=""):
        self.conn.execute("""
            INSERT INTO diesel_payments(week_fk, pay_date, amount, note, created_at)
            VALUES (?, ?, ?, ?, ?)
        """, (week_fk, pay_date, float(amount), note.strip(),
              datetime.now().isoformat(timespec="seconds")))
        self.conn.commit()

    def list_diesel(self, week_fk):
        cur = self.conn.cursor()
        cur.execute("""
            SELECT id, amount, pay_date
            FROM diesel_payments
            WHERE week_fk=?
            ORDER BY pay_date ASC, id ASC
        """, (week_fk,))
        return cur.fetchall()

    def delete_diesel(self, diesel_id):
        self.conn.execute("DELETE FROM diesel_payments WHERE id=?", (diesel_id,))
        self.conn.commit()

    # ---------- Deductions ----------
    def add_deduction(self, week_fk, ded_date, title, amount, note=""):
        self.conn.execute("""
            INSERT INTO deductions(week_fk, ded_date, title, amount, note, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
        """, (week_fk, ded_date, title.strip(), float(amount), note.strip(),
              datetime.now().isoformat(timespec="seconds")))
        self.conn.commit()

    def list_deductions(self, week_fk):
        cur = self.conn.cursor()
        cur.execute("""
            SELECT id, ded_date, title, amount
            FROM deductions
            WHERE week_fk=?
            ORDER BY ded_date ASC, id ASC
        """, (week_fk,))
        return cur.fetchall()

    def delete_deduction(self, ded_id):
        self.conn.execute("DELETE FROM deductions WHERE id=?", (ded_id,))
        self.conn.commit()

    # ---------- Transfers ----------
    def add_transfer(self, week_fk, tr_date, amount, note=""):
        self.conn.execute("""
            INSERT INTO transfers(week_fk, tr_date, amount, note, created_at)
            VALUES (?, ?, ?, ?, ?)
        """, (week_fk, tr_date, float(amount), note.strip(),
              datetime.now().isoformat(timespec="seconds")))
        self.conn.commit()

    def list_transfers(self, week_fk):
        cur = self.conn.cursor()
        cur.execute("""
            SELECT id, tr_date, amount
            FROM transfers
            WHERE week_fk=?
            ORDER BY tr_date ASC, id ASC
        """, (week_fk,))
        return cur.fetchall()

    def delete_transfer(self, tr_id):
        self.conn.execute("DELETE FROM transfers WHERE id=?", (tr_id,))
        self.conn.commit()

    # ---------- Totals ----------
    def totals_week(self, week_fk):
        cur = self.conn.cursor()

        cur.execute("SELECT COALESCE(SUM(amount),0) FROM trips WHERE week_fk=?", (week_fk,))
        trips_sum = float(cur.fetchone()[0] or 0)

        cur.execute("SELECT COALESCE(SUM(amount),0) FROM diesel_payments WHERE week_fk=?", (week_fk,))
        diesel_sum = float(cur.fetchone()[0] or 0)

        cur.execute("SELECT COALESCE(SUM(amount),0) FROM deductions WHERE week_fk=?", (week_fk,))
        ded_sum = float(cur.fetchone()[0] or 0)

        cur.execute("SELECT COALESCE(SUM(amount),0) FROM transfers WHERE week_fk=?", (week_fk,))
        transferred = float(cur.fetchone()[0] or 0)

        net_due = round(trips_sum - diesel_sum - ded_sum, 2)
        remaining_after_transfer = round(net_due - transferred, 2)
        return trips_sum, diesel_sum, ded_sum, transferred, net_due, remaining_after_transfer

    def totals_all_drivers(self, start_date: str = "", end_date: str = ""):
        params = []
        where = []
        if start_date:
            where.append("date(w.end_date) >= date(?)")
            params.append(start_date)
        if end_date:
            where.append("date(w.end_date) <= date(?)")
            params.append(end_date)
        where_sql = ("WHERE " + " AND ".join(where)) if where else ""

        q = f"""
        WITH wk AS (
            SELECT w.id AS week_id, w.driver_id
            FROM weeks w
            {where_sql}
        ),
        t AS (
            SELECT week_fk, SUM(amount) AS trips_sum
            FROM trips
            GROUP BY week_fk
        ),
        di AS (
            SELECT week_fk, SUM(amount) AS diesel_sum
            FROM diesel_payments
            GROUP BY week_fk
        ),
        de AS (
            SELECT week_fk, SUM(amount) AS ded_sum
            FROM deductions
            GROUP BY week_fk
        ),
        per_week AS (
            SELECT
                wk.driver_id,
                COALESCE(t.trips_sum, 0) AS trips_sum,
                COALESCE(di.diesel_sum, 0) AS diesel_sum,
                COALESCE(de.ded_sum, 0) AS ded_sum
            FROM wk
            LEFT JOIN t  ON t.week_fk  = wk.week_id
            LEFT JOIN di ON di.week_fk = wk.week_id
            LEFT JOIN de ON de.week_fk = wk.week_id
        )
        SELECT
            d.id AS driver_id,
            d.name AS driver_name,
            COALESCE(SUM(per_week.trips_sum), 0) AS trips_sum,
            COALESCE(SUM(per_week.diesel_sum), 0) AS diesel_sum,
            COALESCE(SUM(per_week.ded_sum), 0) AS ded_sum,
            COALESCE(SUM(per_week.trips_sum), 0)
              - COALESCE(SUM(per_week.diesel_sum), 0)
              - COALESCE(SUM(per_week.ded_sum), 0) AS net
        FROM drivers d
        LEFT JOIN per_week ON per_week.driver_id = d.id
        GROUP BY d.id, d.name
        ORDER BY net DESC
        """
        cur = self.conn.cursor()
        cur.execute(q, params)
        return cur.fetchall()


class App(tk.Tk):
    def __init__(self):
        super().__init__()
        self.title("نظام السواقين الأسبوعي")
        self.geometry("1500x900")
        self.minsize(1280, 740)

        self.db = DB()
        self.selected_driver_id = None
        self.selected_week_fk = None

        self._ui()
        self._enable_global_clipboard_shortcuts()
        self._refresh_drivers()

    # ✅ Ctrl+C/V/X/A مضمون (Entry + Text)
    def _enable_global_clipboard_shortcuts(self):
        def is_entry(w):
            return isinstance(w, (tk.Entry, ttk.Entry))

        def is_text(w):
            return isinstance(w, tk.Text)

        def copy(event):
            w = event.widget
            try:
                if is_entry(w):
                    sel = w.selection_get()
                elif is_text(w):
                    sel = w.get("sel.first", "sel.last")
                else:
                    return
                self.clipboard_clear()
                self.clipboard_append(sel)
            except:
                pass
            return "break"

        def paste(event):
            w = event.widget
            try:
                txt = self.clipboard_get()
            except:
                return "break"
            try:
                if is_entry(w) or is_text(w):
                    w.insert(tk.INSERT, txt)
            except:
                pass
            return "break"

        def cut(event):
            w = event.widget
            try:
                if is_entry(w):
                    sel = w.selection_get()
                    w.delete("sel.first", "sel.last")
                elif is_text(w):
                    sel = w.get("sel.first", "sel.last")
                    w.delete("sel.first", "sel.last")
                else:
                    return
                self.clipboard_clear()
                self.clipboard_append(sel)
            except:
                pass
            return "break"

        def select_all(event):
            w = event.widget
            try:
                if is_entry(w):
                    w.selection_range(0, tk.END)
                    w.icursor(tk.END)
                elif is_text(w):
                    w.tag_add("sel", "1.0", "end-1c")
                    w.mark_set(tk.INSERT, "1.0")
            except:
                pass
            return "break"


    # ------------------- UI -------------------
    def _ui(self):
        self.columnconfigure(1, weight=1)
        self.rowconfigure(0, weight=1)

        left = ttk.Frame(self, padding=10)
        left.grid(row=0, column=0, sticky="ns")
        left.rowconfigure(2, weight=1)

        ttk.Label(left, text="السواقين", font=("Segoe UI", 12, "bold")).grid(row=0, column=0, sticky="w")

        sfrm = ttk.Frame(left)
        sfrm.grid(row=1, column=0, sticky="ew", pady=(8, 6))
        sfrm.columnconfigure(0, weight=1)

        self.driver_q = tk.StringVar()
        ent = ttk.Entry(sfrm, textvariable=self.driver_q)
        ent.grid(row=0, column=0, sticky="ew")
        ent.bind("<KeyRelease>", lambda _=None: self._refresh_drivers())
        ttk.Button(sfrm, text="إضافة/تعديل", command=self._driver_form).grid(row=0, column=1, padx=(6, 0))
        ttk.Button(sfrm, text="حذف", command=self._delete_driver).grid(row=0, column=2, padx=(6, 0))

        self.dtree = ttk.Treeview(left, columns=("name", "phone"), show="headings", height=26)
        self.dtree.grid(row=2, column=0, sticky="nsew")
        self.dtree.heading("name", text="الاسم")
        self.dtree.heading("phone", text="الجوال")
        self.dtree.column("name", width=230, anchor="e")
        self.dtree.column("phone", width=130, anchor="e")
        self.dtree.bind("<<TreeviewSelect>>", self._on_driver_select)

        right = ttk.Frame(self, padding=10)
        right.grid(row=0, column=1, sticky="nsew")
        right.columnconfigure(0, weight=1)
        right.rowconfigure(1, weight=1)

        top = ttk.Frame(right)
        top.grid(row=0, column=0, sticky="ew")
        top.columnconfigure(0, weight=1)

        self.header = ttk.Label(top, text="اختر سائق", font=("Segoe UI", 13, "bold"))
        self.header.grid(row=0, column=0, sticky="w")
        self.bankline = ttk.Label(top, text="", font=("Segoe UI", 10))
        self.bankline.grid(row=0, column=1, sticky="e")

        nb = ttk.Notebook(right)
        nb.grid(row=1, column=0, sticky="nsew")

        self.tab_week = ttk.Frame(nb, padding=10)
        self.tab_report = ttk.Frame(nb, padding=10)
        self.tab_stats = ttk.Frame(nb, padding=10)

        nb.add(self.tab_week, text="إدخال الأسبوع")
        nb.add(self.tab_report, text="التقرير + Excel")
        nb.add(self.tab_stats, text="الإحصائيات")

        self._build_week_tab()
        self._build_report_tab()
        self._build_stats_tab()

    # ------------------- Drivers -------------------
    def _refresh_drivers(self):
        for i in self.dtree.get_children():
            self.dtree.delete(i)
        for did, name, phone, bank, acc, iban in self.db.list_drivers(self.driver_q.get()):
            self.dtree.insert("", "end", iid=str(did), values=(name, phone))
        self._refresh_report_driver_list()

    def _on_driver_select(self, _evt=None):
        sel = self.dtree.selection()
        if not sel:
            return
        self.selected_driver_id = int(sel[0])
        d = self.db.get_driver(self.selected_driver_id)
        if d:
            _, name, phone, bank, acc, iban = d
            self.header.config(text=f"السائق: {name}")
            self.bankline.config(text=f"{bank} | {acc} | {iban}")
        self._refresh_weeks()
        self._refresh_stats()
        self._refresh_report_driver_list()

    def _driver_form(self):
        did = self.selected_driver_id
        init = self.db.get_driver(did) if did else None

        win = tk.Toplevel(self)
        win.title("بيانات السائق")
        win.grab_set()

        frm = ttk.Frame(win, padding=12)
        frm.grid(row=0, column=0)

        name = tk.StringVar(value=init[1] if init else "")
        phone = tk.StringVar(value=init[2] if init else "")
        bank = tk.StringVar(value=init[3] if init else "مصرف الراجحي")
        acc = tk.StringVar(value=init[4] if init else "")
        iban = tk.StringVar(value=init[5] if init else "")

        def row(lbl, r, var, w=55):
            ttk.Label(frm, text=lbl).grid(row=r, column=0, sticky="w", pady=4)
            e = ttk.Entry(frm, textvariable=var, width=w)
            e.grid(row=r, column=1, pady=4)
            return e

        row("الاسم*", 0, name)
        row("الجوال", 1, phone)
        row("البنك", 2, bank)
        row("اسم الحساب (بالإنجليزي)", 3, acc)
        row("IBAN", 4, iban)

        def save():
            if not name.get().strip():
                messagebox.showerror("خطأ", "الاسم مطلوب")
                return
            self.db.upsert_driver(did, name.get(), phone.get(), bank.get(), acc.get(), iban.get().replace(" ", ""))
            self._refresh_drivers()
            self._refresh_stats()
            win.destroy()

        ttk.Button(frm, text="حفظ", command=save).grid(row=5, column=1, sticky="e", pady=(10, 0))

    def _delete_driver(self):
        if not self.selected_driver_id:
            return
        if not messagebox.askyesno("تأكيد", "حذف السائق وجميع أسابيعه؟"):
            return
        self.db.delete_driver(self.selected_driver_id)
        self.selected_driver_id = None
        self.selected_week_fk = None
        self.header.config(text="اختر سائق")
        self.bankline.config(text="")
        self._refresh_drivers()
        self._refresh_weeks()
        self._set_report_text("اختر سائق/أسبوع لعرض التقرير.")
        self._refresh_stats()

    # ------------------- Week Tab (✅ تم تعديل التخطيط فقط لحل خروج الخصومات) -------------------
    def _build_week_tab(self):
        self.tab_week.columnconfigure(0, weight=1)
        self.tab_week.rowconfigure(2, weight=1)

        top = ttk.LabelFrame(self.tab_week, text="اختيار/إنشاء/إدارة أسبوع")
        top.grid(row=0, column=0, sticky="ew")

        ttk.Label(top, text="بداية الأسبوع (YYYY-MM-DD)").grid(row=0, column=0, padx=(8, 4), pady=6)
        self.week_start = tk.StringVar(value=اليوم())
        ttk.Entry(top, textvariable=self.week_start, width=14).grid(row=0, column=1, pady=6)

        ttk.Label(top, text="نهاية الأسبوع (YYYY-MM-DD)").grid(row=0, column=2, padx=(10, 4), pady=6)
        self.week_end = tk.StringVar(value=اليوم())
        ttk.Entry(top, textvariable=self.week_end, width=14).grid(row=0, column=3, pady=6)

        ttk.Button(top, text="إنشاء/فتح الأسبوع", command=self._open_week).grid(row=0, column=4, padx=(10, 0), pady=6)
        ttk.Button(top, text="تعديل مدى الأسبوع", command=self._edit_week_range).grid(row=0, column=5, padx=(6, 0), pady=6)
        ttk.Button(top, text="حذف الأسبوع", command=self._delete_week).grid(row=0, column=6, padx=(6, 8), pady=6)

        self.weeks_tree = ttk.Treeview(self.tab_week, columns=("n", "wk", "range"), show="headings", height=8)
        self.weeks_tree.grid(row=1, column=0, sticky="ew", pady=(10, 10))
        self.weeks_tree.heading("n", text="م")
        self.weeks_tree.heading("wk", text="الأسبوع")
        self.weeks_tree.heading("range", text="المدى")
        self.weeks_tree.column("n", width=50, anchor="center")
        self.weeks_tree.column("wk", width=320, anchor="e")
        self.weeks_tree.column("range", width=360, anchor="e")
        self.weeks_tree.bind("<<TreeviewSelect>>", self._on_week_select)

        # ✅ PanedWindow: يمنع خروج (الخصومات/الديزل/التحويل) خارج الشاشة + قابل للسحب
        pan = ttk.Panedwindow(self.tab_week, orient="horizontal")
        pan.grid(row=2, column=0, sticky="nsew")
        self.tab_week.rowconfigure(2, weight=1)
        self.tab_week.columnconfigure(0, weight=1)

        trips = ttk.LabelFrame(pan, text="رحلات الأسبوع")
        side = ttk.Frame(pan)
        pan.add(trips, weight=3)
        pan.add(side, weight=1)

        trips.columnconfigure(9, weight=1)
        trips.rowconfigure(2, weight=1)
        side.columnconfigure(0, weight=1)

        # ---------- حقول الرحلات ----------
        self.trip_date = tk.StringVar(value=اليوم())
        self.trip_area = tk.StringVar(value="")
        self.trip_amount = tk.StringVar(value="")
        self.trip_bayan = tk.StringVar(value="")
        self.trip_container = tk.StringVar(value="")
        self.trip_client = tk.StringVar(value="")
        self.trip_note = tk.StringVar(value="")

        ttk.Label(trips, text="التاريخ").grid(row=0, column=0, padx=(8, 4), pady=6)
        ttk.Entry(trips, textvariable=self.trip_date, width=12).grid(row=0, column=1, pady=6)

        ttk.Label(trips, text="المنطقة").grid(row=0, column=2, padx=(10, 4), pady=6)
        ttk.Entry(trips, textvariable=self.trip_area, width=14).grid(row=0, column=3, pady=6)

        ttk.Label(trips, text="المبلغ").grid(row=0, column=4, padx=(10, 4), pady=6)
        ttk.Entry(trips, textvariable=self.trip_amount, width=10).grid(row=0, column=5, pady=6)

        ttk.Label(trips, text="رقم البيان").grid(row=0, column=6, padx=(10, 4), pady=6)
        ttk.Entry(trips, textvariable=self.trip_bayan, width=14).grid(row=0, column=7, pady=6)

        ttk.Label(trips, text="الحاوية").grid(row=0, column=8, padx=(10, 4), pady=6)
        ttk.Entry(trips, textvariable=self.trip_container, width=16).grid(row=0, column=9, pady=6)

        ttk.Label(trips, text="العميل").grid(row=1, column=0, padx=(8, 4), pady=6)
        ttk.Entry(trips, textvariable=self.trip_client, width=18).grid(row=1, column=1, pady=6)

        ttk.Label(trips, text="ملاحظة").grid(row=1, column=2, padx=(10, 4), pady=6)
        ttk.Entry(trips, textvariable=self.trip_note, width=34).grid(row=1, column=3, columnspan=3, pady=6)

        ttk.Button(trips, text="إضافة رحلة", command=self._add_trip).grid(row=1, column=9, padx=(10, 8), pady=6, sticky="e")

        self.trips_tree = ttk.Treeview(trips, columns=("n", "area", "amt", "bayan", "cont", "client"),
                                       show="headings", height=12)
        self.trips_tree.grid(row=2, column=0, columnspan=10, sticky="nsew", padx=6, pady=(6, 6))
        for col, txt, w, anchor in [
            ("n", "م", 40, "center"),
            ("area", "المنطقة", 160, "e"),
            ("amt", "المبلغ", 100, "e"),
            ("bayan", "رقم البيان", 160, "e"),
            ("cont", "الحاوية", 190, "e"),
            ("client", "العميل", 260, "e"),
        ]:
            self.trips_tree.heading(col, text=txt)
            self.trips_tree.column(col, width=w, anchor=anchor)

        btnrow = ttk.Frame(trips)
        btnrow.grid(row=3, column=0, columnspan=10, sticky="ew", padx=6, pady=(0, 8))
        ttk.Button(btnrow, text="تعديل الرحلة المحددة", command=self._edit_trip).pack(side="right", padx=6)
        ttk.Button(btnrow, text="حذف الرحلة المحددة", command=self._delete_trip).pack(side="right")
        self.trips_tree.bind("<Double-1>", lambda e: self._edit_trip())

        # ---------- العمود الجانبي ----------
        diesel = ttk.LabelFrame(side, text="ديزل")
        diesel.grid(row=0, column=0, sticky="ew")
        self.diesel_amount = tk.StringVar(value="")
        self.diesel_date = tk.StringVar(value=اليوم())
        ttk.Label(diesel, text="مبلغ").grid(row=0, column=0, padx=(8, 4), pady=6)
        ttk.Entry(diesel, textvariable=self.diesel_amount, width=10).grid(row=0, column=1, pady=6)
        ttk.Label(diesel, text="تاريخ").grid(row=0, column=2, padx=(10, 4), pady=6)
        ttk.Entry(diesel, textvariable=self.diesel_date, width=12).grid(row=0, column=3, pady=6)
        ttk.Button(diesel, text="إضافة", command=self._add_diesel).grid(row=0, column=4, padx=(10, 8), pady=6)

        self.diesel_tree = ttk.Treeview(diesel, columns=("amt", "dt"), show="headings", height=5)
        self.diesel_tree.grid(row=1, column=0, columnspan=5, sticky="ew", padx=6, pady=(0, 6))
        self.diesel_tree.heading("amt", text="المبلغ")
        self.diesel_tree.heading("dt", text="التاريخ")
        self.diesel_tree.column("amt", width=100, anchor="e")
        self.diesel_tree.column("dt", width=130, anchor="e")
        ttk.Button(diesel, text="حذف المحدد", command=self._delete_diesel).grid(row=2, column=4, sticky="e", padx=8, pady=(0, 8))

        ded = ttk.LabelFrame(side, text="خصومات أخرى")
        ded.grid(row=1, column=0, sticky="ew", pady=(10, 0))

        self.ded_title = tk.StringVar(value="مخالفة")
        self.ded_amount = tk.StringVar(value="")
        self.ded_date = tk.StringVar(value=اليوم())

        ttk.Label(ded, text="النوع").grid(row=0, column=0, padx=(8, 4), pady=6)
        ttk.Entry(ded, textvariable=self.ded_title, width=14).grid(row=0, column=1, pady=6)

        ttk.Label(ded, text="مبلغ").grid(row=0, column=2, padx=(10, 4), pady=6)
        ttk.Entry(ded, textvariable=self.ded_amount, width=10).grid(row=0, column=3, pady=6)

        ttk.Label(ded, text="تاريخ").grid(row=0, column=4, padx=(10, 4), pady=6)
        ttk.Entry(ded, textvariable=self.ded_date, width=12).grid(row=0, column=5, pady=6)

        ttk.Button(ded, text="إضافة", command=self._add_ded).grid(
            row=1, column=0, columnspan=7, sticky="e", padx=(10, 8), pady=(0, 6)
        )

        self.ded_tree = ttk.Treeview(ded, columns=("dt", "title", "amt"), show="headings", height=5)
        self.ded_tree.grid(row=2, column=0, columnspan=7, sticky="ew", padx=6, pady=(0, 6))
        self.ded_tree.heading("dt", text="التاريخ")
        self.ded_tree.heading("title", text="النوع")
        self.ded_tree.heading("amt", text="المبلغ")
        self.ded_tree.column("dt", width=120, anchor="e")
        self.ded_tree.column("title", width=160, anchor="e")
        self.ded_tree.column("amt", width=100, anchor="e")

        ttk.Button(ded, text="حذف المحدد", command=self._delete_ded).grid(
            row=3, column=0, columnspan=7, sticky="e", padx=8, pady=(0, 8)
        )

        tr = ttk.LabelFrame(side, text="تحويل (تسجيل)")
        tr.grid(row=2, column=0, sticky="ew", pady=(10, 0))
        self.tr_amount = tk.StringVar(value="")
        self.tr_date = tk.StringVar(value=اليوم())
        ttk.Label(tr, text="مبلغ").grid(row=0, column=0, padx=(8, 4), pady=6)
        ttk.Entry(tr, textvariable=self.tr_amount, width=10).grid(row=0, column=1, pady=6)
        ttk.Label(tr, text="تاريخ").grid(row=0, column=2, padx=(10, 4), pady=6)
        ttk.Entry(tr, textvariable=self.tr_date, width=12).grid(row=0, column=3, pady=6)
        ttk.Button(tr, text="تسجيل", command=self._add_transfer).grid(row=0, column=4, padx=(10, 8), pady=6)

        self.tr_tree = ttk.Treeview(tr, columns=("dt", "amt"), show="headings", height=5)
        self.tr_tree.grid(row=1, column=0, columnspan=5, sticky="ew", padx=6, pady=(0, 6))
        self.tr_tree.heading("dt", text="التاريخ")
        self.tr_tree.heading("amt", text="المبلغ")
        self.tr_tree.column("dt", width=120, anchor="e")
        self.tr_tree.column("amt", width=100, anchor="e")
        ttk.Button(tr, text="حذف المحدد", command=self._delete_transfer).grid(row=2, column=4, sticky="e", padx=8, pady=(0, 8))

        self.summary_lbl = ttk.Label(self.tab_week, text="—", font=("Segoe UI", 11, "bold"))
        self.summary_lbl.grid(row=3, column=0, sticky="w", pady=(8, 0))

    # ✅ ترقيم الأسبوع: الأحدث فوق وبرقم أكبر
    def _refresh_weeks(self):
        for i in self.weeks_tree.get_children():
            self.weeks_tree.delete(i)
        self.selected_week_fk = None
        self._refresh_week_details()

        if not self.selected_driver_id:
            return

        weeks = self.db.list_weeks(self.selected_driver_id)  # أحدث أسبوع أولاً
        total = len(weeks)

        for idx, (wk_fk, wk_id, wk_no, year, start, end) in enumerate(weeks):
            number = total - idx  # أعلى رقم للأحدث (فوق)
            self.weeks_tree.insert("", "end", iid=str(wk_fk),
                                   values=(number, wk_id, f"{start} -> {end}"))

        self._refresh_report_week_list()

    def _open_week(self):
        if not self.selected_driver_id:
            messagebox.showwarning("تنبيه", "اختر سائق أولاً")
            return
        start = self.week_start.get().strip()
        end = self.week_end.get().strip()
        try:
            datetime.strptime(start, "%Y-%m-%d")
            datetime.strptime(end, "%Y-%m-%d")
        except:
            messagebox.showerror("خطأ", "صيغة التاريخ لازم YYYY-MM-DD")
            return

        try:
            wk_fk = self.db.ensure_week_manual(self.selected_driver_id, start, end)
        except ValueError as ve:
            messagebox.showerror("خطأ", str(ve))
            return

        self._refresh_weeks()
        self.weeks_tree.selection_set(str(wk_fk))
        self.weeks_tree.see(str(wk_fk))
        self._on_week_select()

    def _on_week_select(self, _evt=None):
        sel = self.weeks_tree.selection()
        if not sel:
            return
        self.selected_week_fk = int(sel[0])
        self._refresh_week_details()

    def _delete_week(self):
        if not self.selected_driver_id or not self.selected_week_fk:
            messagebox.showwarning("تنبيه", "حدد أسبوع أولاً")
            return
        if not messagebox.askyesno("تأكيد", "حذف الأسبوع وكل بياناته؟"):
            return
        self.db.delete_week(self.selected_week_fk)
        self.selected_week_fk = None
        self._refresh_weeks()
        self._set_report_text("اختر سائق/أسبوع لعرض التقرير.")
        self._refresh_stats()

    def _edit_week_range(self):
        if not self.selected_driver_id or not self.selected_week_fk:
            messagebox.showwarning("تنبيه", "حدد أسبوع أولاً")
            return

        w = self.db.get_week(self.selected_week_fk)
        cur_id, cur_start, cur_end = w[2], w[5], w[6]

        win = tk.Toplevel(self)
        win.title("تعديل مدى الأسبوع")
        win.grab_set()
        frm = ttk.Frame(win, padding=12)
        frm.grid(row=0, column=0)

        ttk.Label(frm, text=f"الحالي: {cur_id}", font=("Segoe UI", 10, "bold")).grid(
            row=0, column=0, columnspan=2, sticky="w", pady=(0, 10)
        )

        ttk.Label(frm, text="بداية جديدة (YYYY-MM-DD):").grid(row=1, column=0, sticky="w", pady=6)
        vstart = tk.StringVar(value=cur_start)
        ttk.Entry(frm, textvariable=vstart, width=16).grid(row=1, column=1, sticky="w", pady=6)

        ttk.Label(frm, text="نهاية جديدة (YYYY-MM-DD):").grid(row=2, column=0, sticky="w", pady=6)
        vend = tk.StringVar(value=cur_end)
        ttk.Entry(frm, textvariable=vend, width=16).grid(row=2, column=1, sticky="w", pady=6)

        def apply():
            s = vstart.get().strip()
            e_ = vend.get().strip()
            try:
                self.db.update_week_manual_range(self.selected_week_fk, self.selected_driver_id, s, e_)
            except Exception as ex:
                messagebox.showerror("خطأ", str(ex))
                return
            self._refresh_weeks()
            self.weeks_tree.selection_set(str(self.selected_week_fk))
            self.weeks_tree.see(str(self.selected_week_fk))
            self._refresh_week_details()
            win.destroy()

        ttk.Button(frm, text="تطبيق", command=apply).grid(row=3, column=1, sticky="e", pady=(10, 0))

    def _refresh_week_details(self):
        for t in self.trips_tree.get_children():
            self.trips_tree.delete(t)
        for t in self.diesel_tree.get_children():
            self.diesel_tree.delete(t)
        for t in self.ded_tree.get_children():
            self.ded_tree.delete(t)
        for t in self.tr_tree.get_children():
            self.tr_tree.delete(t)

        if not self.selected_week_fk:
            self.summary_lbl.config(text="—")
            return

        trips = self.db.list_trips(self.selected_week_fk)
        for i, (tid, tdate, area, amt, bayan, cont, client) in enumerate(trips, start=1):
            self.trips_tree.insert("", "end", iid=str(tid),
                                   values=(str(i), area, f"{int(amt):,}", bayan, cont, client))

        for did, amt, dt_ in self.db.list_diesel(self.selected_week_fk):
            self.diesel_tree.insert("", "end", iid=str(did), values=(f"{int(amt):,}", dt_))

        for ddid, ddt, title, amt in self.db.list_deductions(self.selected_week_fk):
            self.ded_tree.insert("", "end", iid=str(ddid), values=(ddt, title, f"{int(amt):,}"))

        for trid, ddt, amt in self.db.list_transfers(self.selected_week_fk):
            self.tr_tree.insert("", "end", iid=str(trid), values=(ddt, f"{int(amt):,}"))

        trips_sum, diesel_sum, ded_sum, transferred, net_due, remaining_after_transfer = self.db.totals_week(self.selected_week_fk)

        self.summary_lbl.config(
            text=f"مجموع الرحلات: {fmt(trips_sum)} | ديزل: {fmt(diesel_sum)} | خصومات: {fmt(ded_sum)} | "
                 f"الصافي (له/عليه): {fmt(net_due)} | محوّل مسجّل: {fmt(transferred)} | المتبقي: {fmt(remaining_after_transfer)}"
        )

        if self.selected_driver_id and self.selected_week_fk:
            self._render_report_text(self.selected_driver_id, self.selected_week_fk)

        self._refresh_report_week_list()
        self._refresh_stats()

    # ---------- Adds/Deletes + Edit Trip ----------
    def _add_trip(self):
        if not self.selected_week_fk:
            messagebox.showwarning("تنبيه", "افتح أسبوع أولاً")
            return
        try:
            datetime.strptime(self.trip_date.get().strip(), "%Y-%m-%d")
        except:
            messagebox.showerror("خطأ", "تاريخ الرحلة YYYY-MM-DD")
            return
        amt = رقم(self.trip_amount.get())
        if amt <= 0:
            messagebox.showerror("خطأ", "المبلغ لازم أكبر من صفر")
            return
        if not self.trip_area.get().strip() or not self.trip_bayan.get().strip() or not self.trip_container.get().strip() or not self.trip_client.get().strip():
            messagebox.showerror("خطأ", "المنطقة/البيان/الحاوية/العميل مطلوبة")
            return

        self.db.add_trip(
            self.selected_week_fk,
            self.trip_date.get().strip(),
            self.trip_area.get(),
            amt,
            self.trip_bayan.get(),
            self.trip_container.get(),
            self.trip_client.get(),
            note=self.trip_note.get()
        )
        self.trip_area.set("")
        self.trip_amount.set("")
        self.trip_bayan.set("")
        self.trip_container.set("")
        self.trip_client.set("")
        self.trip_note.set("")
        self._refresh_week_details()

    def _delete_trip(self):
        sel = self.trips_tree.selection()
        if not sel:
            return
        if not messagebox.askyesno("تأكيد", "حذف الرحلة؟"):
            return
        self.db.delete_trip(int(sel[0]))
        self._refresh_week_details()

    def _edit_trip(self):
        sel = self.trips_tree.selection()
        if not sel:
            messagebox.showwarning("تنبيه", "حدد رحلة أولاً")
            return
        trip_id = int(sel[0])
        trip = self.db.get_trip(trip_id)
        if not trip:
            return

        _, week_fk, trip_date, area, amount, bayan_no, container_no, client, note = trip

        win = tk.Toplevel(self)
        win.title("تعديل رحلة")
        win.grab_set()
        frm = ttk.Frame(win, padding=12)
        frm.grid(row=0, column=0)

        v_date = tk.StringVar(value=trip_date)
        v_area = tk.StringVar(value=area)
        v_amt = tk.StringVar(value=str(int(amount)) if float(amount).is_integer() else str(amount))
        v_bayan = tk.StringVar(value=bayan_no)
        v_cont = tk.StringVar(value=container_no)
        v_client = tk.StringVar(value=client)
        v_note = tk.StringVar(value=note or "")

        def row(lbl, r, var, w=40):
            ttk.Label(frm, text=lbl).grid(row=r, column=0, sticky="w", pady=4)
            e = ttk.Entry(frm, textvariable=var, width=w)
            e.grid(row=r, column=1, pady=4, sticky="w")
            return e

        row("التاريخ", 0, v_date, 16)
        row("المنطقة", 1, v_area, 40)
        row("المبلغ", 2, v_amt, 16)
        row("رقم البيان", 3, v_bayan, 24)
        row("الحاوية", 4, v_cont, 24)
        row("العميل", 5, v_client, 40)
        row("ملاحظة", 6, v_note, 40)

        def save():
            try:
                datetime.strptime(v_date.get().strip(), "%Y-%m-%d")
            except:
                messagebox.showerror("خطأ", "صيغة التاريخ YYYY-MM-DD")
                return
            amt = رقم(v_amt.get())
            if amt <= 0:
                messagebox.showerror("خطأ", "المبلغ لازم أكبر من صفر")
                return
            if not v_area.get().strip() or not v_bayan.get().strip() or not v_cont.get().strip() or not v_client.get().strip():
                messagebox.showerror("خطأ", "المنطقة/البيان/الحاوية/العميل مطلوبة")
                return

            self.db.update_trip(trip_id, v_date.get().strip(), v_area.get().strip(), amt,
                                v_bayan.get().strip(), v_cont.get().strip(), v_client.get().strip(),
                                v_note.get().strip())
            win.destroy()
            self._refresh_week_details()

        ttk.Button(frm, text="حفظ التعديل", command=save).grid(row=7, column=1, sticky="e", pady=(10, 0))

    def _add_diesel(self):
        if not self.selected_week_fk:
            messagebox.showwarning("تنبيه", "افتح أسبوع أولاً")
            return
        try:
            datetime.strptime(self.diesel_date.get().strip(), "%Y-%m-%d")
        except:
            messagebox.showerror("خطأ", "تاريخ الديزل YYYY-MM-DD")
            return
        amt = رقم(self.diesel_amount.get())
        if amt <= 0:
            messagebox.showerror("خطأ", "مبلغ الديزل لازم أكبر من صفر")
            return
        self.db.add_diesel(self.selected_week_fk, self.diesel_date.get().strip(), amt)
        self.diesel_amount.set("")
        self._refresh_week_details()

    def _delete_diesel(self):
        sel = self.diesel_tree.selection()
        if not sel:
            return
        self.db.delete_diesel(int(sel[0]))
        self._refresh_week_details()

    def _add_ded(self):
        if not self.selected_week_fk:
            messagebox.showwarning("تنبيه", "افتح أسبوع أولاً")
            return
        try:
            datetime.strptime(self.ded_date.get().strip(), "%Y-%m-%d")
        except:
            messagebox.showerror("خطأ", "تاريخ الخصم YYYY-MM-DD")
            return
        amt = رقم(self.ded_amount.get())
        if amt <= 0:
            messagebox.showerror("خطأ", "مبلغ الخصم لازم أكبر من صفر")
            return
        if not self.ded_title.get().strip():
            messagebox.showerror("خطأ", "نوع الخصم مطلوب")
            return
        self.db.add_deduction(self.selected_week_fk, self.ded_date.get().strip(), self.ded_title.get(), amt)
        self.ded_amount.set("")
        self._refresh_week_details()

    def _delete_ded(self):
        sel = self.ded_tree.selection()
        if not sel:
            return
        self.db.delete_deduction(int(sel[0]))
        self._refresh_week_details()

    def _add_transfer(self):
        if not self.selected_week_fk:
            messagebox.showwarning("تنبيه", "افتح أسبوع أولاً")
            return
        try:
            datetime.strptime(self.tr_date.get().strip(), "%Y-%m-%d")
        except:
            messagebox.showerror("خطأ", "تاريخ التحويل YYYY-MM-DD")
            return
        amt = رقم(self.tr_amount.get())
        if amt <= 0:
            messagebox.showerror("خطأ", "مبلغ التحويل لازم أكبر من صفر")
            return
        self.db.add_transfer(self.selected_week_fk, self.tr_date.get().strip(), amt)
        self.tr_amount.set("")
        self._refresh_week_details()

    def _delete_transfer(self):
        sel = self.tr_tree.selection()
        if not sel:
            return
        self.db.delete_transfer(int(sel[0]))
        self._refresh_week_details()

    # ------------------- Report Tab -------------------
    def _build_report_tab(self):
        self.tab_report.columnconfigure(0, weight=1)
        self.tab_report.rowconfigure(1, weight=1)

        top = ttk.LabelFrame(self.tab_report, text="اختيار للتقرير/التصدير")
        top.grid(row=0, column=0, sticky="ew", pady=(0, 8))
        top.columnconfigure(10, weight=1)

        self.rep_driver_var = tk.StringVar(value="(اختر)")
        self.rep_week_var = tk.StringVar(value="(اختر)")

        ttk.Label(top, text="السائق").grid(row=0, column=0, padx=(8, 4), pady=6)
        self.rep_driver_cb = ttk.Combobox(top, textvariable=self.rep_driver_var, state="readonly", width=28)
        self.rep_driver_cb.grid(row=0, column=1, pady=6)
        self.rep_driver_cb.bind("<<ComboboxSelected>>", lambda e: self._refresh_report_week_list())

        ttk.Label(top, text="الأسبوع").grid(row=0, column=2, padx=(10, 4), pady=6)
        self.rep_week_cb = ttk.Combobox(top, textvariable=self.rep_week_var, state="readonly", width=50)
        self.rep_week_cb.grid(row=0, column=3, pady=6)

        ttk.Button(top, text="عرض التقرير", command=self._show_selected_report).grid(row=0, column=4, padx=(10, 0), pady=6)
        ttk.Button(top, text="تصدير Excel", command=self._export_selected_excel).grid(row=0, column=5, padx=(6, 0), pady=6)
        ttk.Button(top, text="نسخ التقرير", command=self._copy_report).grid(row=0, column=6, padx=(6, 8), pady=6)

        self.report_text = tk.Text(self.tab_report, wrap="word", height=30, font=("Consolas", 11))
        self.report_text.grid(row=1, column=0, sticky="nsew")

        self._set_report_text("اختر سائق/أسبوع لعرض التقرير.")
        self._refresh_report_driver_list()

    def _refresh_report_driver_list(self):
        drivers = self.db.list_drivers_min()
        items = ["الكل"] + [f"{did} - {name}" for did, name in drivers]
        self.rep_driver_cb["values"] = items

        if self.selected_driver_id:
            d = self.db.get_driver(self.selected_driver_id)
            if d:
                self.rep_driver_var.set(f"{d[0]} - {d[1]}")
        else:
            if self.rep_driver_var.get() not in items:
                self.rep_driver_var.set("(اختر)")

        self._refresh_report_week_list()

    def _refresh_report_week_list(self):
        drv = (self.rep_driver_var.get() or "").strip()
        weeks_display = ["الكل"]

        if drv == "الكل":
            for start, end in self.db.list_unique_week_ranges():
                weeks_display.append(f"{start} -> {end}")
        else:
            try:
                did = int(drv.split("-")[0].strip())
            except:
                self.rep_week_cb["values"] = ["(اختر)"]
                self.rep_week_var.set("(اختر)")
                return
            w = self.db.list_weeks(did)
            for wk_fk, wk_id, wk_no, year, start, end in w:
                weeks_display.append(f"{wk_fk} | {start} -> {end}")

        self.rep_week_cb["values"] = weeks_display
        if self.rep_week_var.get() not in weeks_display:
            self.rep_week_var.set("(اختر)" if "(اختر)" in weeks_display else weeks_display[0])

    def _build_report_block(self, driver_id, week_fk) -> str:
        d = self.db.get_driver(driver_id)
        if not d:
            return "السائق غير موجود.\n"
        _, driver_name, phone, bank, acc, iban = d

        w = self.db.get_week(week_fk)
        if not w:
            return "الأسبوع غير موجود.\n"
        _, _, wk_id, wk_no, year, start, end = w

        trips = self.db.list_trips(week_fk)
        diesel = self.db.list_diesel(week_fk)
        deds = self.db.list_deductions(week_fk)
        trips_sum, diesel_sum, ded_sum, transferred, net_due, remaining_after_transfer = self.db.totals_week(week_fk)

        zero_week = (trips_sum == 0 and diesel_sum == 0 and ded_sum == 0)

        diesel_parts = [f"{int(amt)} ريال ({dt_})" for _id, amt, dt_ in diesel]
        diesel_line = " + ".join(diesel_parts) if diesel_parts else "—"

        ded_parts = [f"{title} {int(amt)} ريال ({ddt})" for _id, ddt, title, amt in deds]
        ded_line = " | ".join(ded_parts) if ded_parts else "—"

        lines = []
        lines.append(f"كشف حساب أسبوعي – السائق: {driver_name}")
        lines.append(f"الأسبوع: {start} الى {end}")
        lines.append(f"رقم الأسبوع: ({wk_no})")
        lines.append("")

        if zero_week:
            lines.append("تنبيه: هذا الأسبوع لا يوجد أي رحلات ولا خصومات (ديزل/خصومات).")
            lines.append("")

        lines.append("الرحلات:")
        if trips:
            for i, (_tid, tdate, area, amt, bayan, cont, client) in enumerate(trips, start=1):
                lines.append(f"{i}) {area} — {int(amt)} ريال")
                lines.append(f"   بيان: {bayan} | العميل: {client} | الحاوية: {cont}")
        else:
            lines.append("— لا توجد رحلات مسجلة لهذا الأسبوع —")

        lines.append("")
        lines.append(f"الديزل: {diesel_line}")
        lines.append(f"الخصومات: {ded_line}")
        lines.append("")
        lines.append("الإجماليات:")
        lines.append(f"- مجموع الرحلات: {int(trips_sum):,}")
        lines.append(f"- مجموع الديزل: {int(diesel_sum):,}")
        lines.append(f"- مجموع الخصومات: {int(ded_sum):,}")
        lines.append("")

        if net_due >= 0:
            lines.append(f"تحويل الصافي: {int(net_due):,} ريال الى {driver_name}")
        else:
            lines.append(f"الصافي بالسالب: {int(abs(net_due)):,} ريال (عليه)")

        if (iban or "").strip():
            lines.append("")
            lines.append("بيانات الحساب البنكي:")
            lines.append(f"{bank}")
            lines.append(f"الاسم: {(acc or '').strip() if (acc or '').strip() else driver_name}")
            lines.append(f"IBAN: {iban.strip()}")

        return "\n".join(lines) + "\n"

    def _show_selected_report(self):
        wk = (self.rep_week_var.get() or "").strip()
        drv = (self.rep_driver_var.get() or "").strip()

        if wk in ("(اختر)", "", None):
            messagebox.showwarning("تنبيه", "اختر الأسبوع (أو الكل)")
            return

        if drv != "الكل" and wk != "الكل":
            try:
                wk_fk = int(wk.split("|")[0].strip())
            except:
                messagebox.showerror("خطأ", "تعذر قراءة الأسبوع")
                return
            w = self.db.get_week(wk_fk)
            if not w:
                messagebox.showerror("خطأ", "الأسبوع غير موجود")
                return
            driver_id = int(w[1])
            self._render_report_text(driver_id, wk_fk)
            return

        if drv == "الكل" and wk != "الكل":
            if "->" not in wk:
                messagebox.showerror("خطأ", "اختر مدى أسبوع صحيح")
                return
            start = wk.split("->")[0].strip()
            end = wk.split("->")[1].strip()

            pairs = self.db.week_ids_by_range(start, end)
            if not pairs:
                self._set_report_text("لا يوجد بيانات لهذا المدى.")
                return

            blocks = []
            for week_fk, driver_id in pairs:
                blocks.append(self._build_report_block(driver_id, week_fk))
                blocks.append("\n" + ("-" * 60) + "\n")

            self._set_report_text("".join(blocks).strip())
            return

        if drv == "الكل" and wk == "الكل":
            allw = self.db.list_all_weeks()
            if not allw:
                self._set_report_text("لا يوجد أسابيع.")
                return

            blocks = []
            for wk_fk, did, dname, wk_id, start, end in allw:
                blocks.append(self._build_report_block(did, wk_fk))
                blocks.append("\n" + ("-" * 60) + "\n")

            self._set_report_text("".join(blocks).strip())
            return

        if drv != "الكل" and wk == "الكل":
            try:
                did = int(drv.split("-")[0].strip())
            except:
                messagebox.showerror("خطأ", "اختر سائق صحيح")
                return

            weeks = self.db.list_weeks(did)
            if not weeks:
                self._set_report_text("لا يوجد أسابيع لهذا السائق.")
                return

            blocks = []
            for wk_fk, wk_id, wk_no, year, start, end in weeks:
                blocks.append(self._build_report_block(did, wk_fk))
                blocks.append("\n" + ("-" * 60) + "\n")

            self._set_report_text("".join(blocks).strip())
            return

    def _set_report_text(self, text: str):
        self.report_text.config(state="normal")
        self.report_text.delete("1.0", "end")
        self.report_text.insert("1.0", text)
        self.report_text.config(state="disabled")

    def _render_report_text(self, driver_id, week_fk):
        if not driver_id or not week_fk:
            self._set_report_text("اختر سائق/أسبوع لعرض التقرير.")
            return
        self._set_report_text(self._build_report_block(driver_id, week_fk).strip())

    def _copy_report(self):
        txt = self.report_text.get("1.0", "end").strip()
        if not txt:
            return
        self.clipboard_clear()
        self.clipboard_append(txt)
        self.update()
        messagebox.showinfo("تم", "تم نسخ التقرير للحافظة.")

    def _export_selected_excel(self):
        wk = (self.rep_week_var.get() or "").strip()
        if wk in ("(اختر)", "", None):
            messagebox.showwarning("تنبيه", "اختر الأسبوع (أو الكل)")
            return
        if wk == "الكل":
            messagebox.showwarning("تنبيه", "اختر أسبوع محدد لتصدير Excel")
            return
        try:
            wk_fk = int(wk.split("|")[0].strip())
        except:
            messagebox.showerror("خطأ", "تعذر قراءة الأسبوع")
            return
        self._export_week_excel(wk_fk)

    def _export_week_excel(self, week_fk: int):
        try:
            from openpyxl import Workbook
            from openpyxl.styles import Font, Alignment
            from openpyxl.utils import get_column_letter
        except Exception:
            messagebox.showerror("ناقص مكتبة", "ثبت openpyxl:\n\npip install openpyxl")
            return

        w = self.db.get_week(week_fk)
        if not w:
            messagebox.showerror("خطأ", "الأسبوع غير موجود")
            return

        _, driver_id, wk_id, wk_no, year, start, end = w
        d = self.db.get_driver(driver_id)
        if not d:
            messagebox.showerror("خطأ", "السائق غير موجود")
            return
        _, driver_name, phone, bank, acc, iban = d

        trips = self.db.list_trips(week_fk)
        trips_sum, diesel_sum, ded_sum, transferred, net_due, remaining_after_transfer = self.db.totals_week(week_fk)

        default_name = f"كشف_أسبوعي_{driver_name}_{start}_{end}.xlsx".replace(" ", "_")
        path = filedialog.asksaveasfilename(defaultextension=".xlsx", initialfile=default_name,
                                            filetypes=[("Excel", "*.xlsx")])
        if not path:
            return

        wb = Workbook()
        ws = wb.active
        ws.title = "Weekly"

        bold = Font(bold=True)
        center = Alignment(horizontal="center")

        ws["A1"] = "كشف حساب أسبوعي"
        ws["A1"].font = Font(bold=True, size=14)

        ws["A3"] = "السائق"
        ws["B3"] = driver_name
        ws["A4"] = "المدى"
        ws["B4"] = f"{start} -> {end}"
        ws["A5"] = "IBAN"
        ws["B5"] = iban

        for c in ["A3", "A4", "A5"]:
            ws[c].font = bold

        ws["D3"] = "مجموع الرحلات"
        ws["E3"] = float(trips_sum)
        ws["D4"] = "الديزل"
        ws["E4"] = float(diesel_sum)
        ws["D5"] = "الخصومات"
        ws["E5"] = float(ded_sum)
        ws["D6"] = "الصافي (له/عليه)"
        ws["E6"] = float(net_due)

        for c in ["D3", "D4", "D5", "D6"]:
            ws[c].font = bold

        start_row = 8
        headers = ["#", "التاريخ", "المنطقة", "المبلغ", "رقم البيان", "الحاوية", "العميل"]
        for i, h in enumerate(headers, 1):
            cell = ws.cell(row=start_row, column=i, value=h)
            cell.font = bold
            cell.alignment = center

        r = start_row + 1
        for i, (_tid, tdate, area, amt, bayan, cont, client) in enumerate(trips, start=1):
            ws.cell(row=r, column=1, value=i)
            ws.cell(row=r, column=2, value=tdate)
            ws.cell(row=r, column=3, value=area)
            ws.cell(row=r, column=4, value=float(amt))
            ws.cell(row=r, column=5, value=bayan)
            ws.cell(row=r, column=6, value=cont)
            ws.cell(row=r, column=7, value=client)
            r += 1

        widths = [5, 12, 18, 12, 18, 20, 22]
        for i, w_ in enumerate(widths, 1):
            ws.column_dimensions[get_column_letter(i)].width = w_

        wb.save(path)
        messagebox.showinfo("تم", "تم تصدير Excel بنجاح.")

    # ------------------- Stats Tab -------------------
    def _build_stats_tab(self):
        self.tab_stats.columnconfigure(0, weight=1)
        self.tab_stats.rowconfigure(2, weight=1)

        top = ttk.LabelFrame(self.tab_stats, text="فلتر الإحصائيات")
        top.grid(row=0, column=0, sticky="ew")

        self.stats_from = tk.StringVar(value="")
        self.stats_to = tk.StringVar(value="")

        ttk.Label(top, text="من (YYYY-MM-DD)").grid(row=0, column=0, padx=(8, 4), pady=6)
        ttk.Entry(top, textvariable=self.stats_from, width=14).grid(row=0, column=1, pady=6)

        ttk.Label(top, text="إلى (YYYY-MM-DD)").grid(row=0, column=2, padx=(10, 4), pady=6)
        ttk.Entry(top, textvariable=self.stats_to, width=14).grid(row=0, column=3, pady=6)

        ttk.Button(top, text="تحديث", command=self._refresh_stats).grid(row=0, column=4, padx=(10, 6), pady=6)

        self.stats_summary = ttk.Label(self.tab_stats, text="—", font=("Segoe UI", 11, "bold"))
        self.stats_summary.grid(row=1, column=0, sticky="w", pady=(10, 6))

        self.stats_tree = ttk.Treeview(
            self.tab_stats,
            columns=("rank", "name", "trips", "diesel", "ded", "net"),
            show="headings",
            height=18
        )
        self.stats_tree.grid(row=2, column=0, sticky="nsew")
        for col, txt, w, anchor in [
            ("rank", "#", 50, "center"),
            ("name", "السائق", 260, "e"),
            ("trips", "إجمالي الرحلات", 140, "e"),
            ("diesel", "إجمالي الديزل", 140, "e"),
            ("ded", "إجمالي الخصومات", 140, "e"),
            ("net", "الصافي", 140, "e"),
        ]:
            self.stats_tree.heading(col, text=txt)
            self.stats_tree.column(col, width=w, anchor=anchor)

        self._refresh_stats()

    def _refresh_stats(self):
        for i in self.stats_tree.get_children():
            self.stats_tree.delete(i)

        f = self.stats_from.get().strip()
        t = self.stats_to.get().strip()
        for v in [f, t]:
            if v:
                try:
                    datetime.strptime(v, "%Y-%m-%d")
                except:
                    self.stats_summary.config(text="صيغة التاريخ لازم YYYY-MM-DD")
                    return

        rows = self.db.totals_all_drivers(f, t)
        total_net = sum(r[5] for r in rows) if rows else 0.0
        top = rows[0] if rows else None
        bottom = rows[-1] if rows else None
        top_txt = f"أعلى صافي: {top[1]} = {fmt(top[5])}" if top else "أعلى صافي: —"
        bottom_txt = f"أقل صافي: {bottom[1]} = {fmt(bottom[5])}" if bottom else "أقل صافي: —"
        period = f"الفترة: {f or 'بداية البيانات'} -> {t or 'اليوم'}"
        self.stats_summary.config(text=f"{period} | إجمالي الصافي: {fmt(total_net)} | {top_txt} | {bottom_txt}")

        for idx, (_did, name, trips_sum, diesel_sum, ded_sum, net) in enumerate(rows, start=1):
            self.stats_tree.insert("", "end", values=(
                idx, name, fmt(trips_sum), fmt(diesel_sum), fmt(ded_sum), fmt(net)
            ))


if __name__ == "__main__":
    try:
        App().mainloop()
    except Exception:
        import traceback
        err = traceback.format_exc()
        try:
            root = tk.Tk()
            root.withdraw()
            messagebox.showerror("خطأ تشغيل", err)
        except:
            print(err)
        raise

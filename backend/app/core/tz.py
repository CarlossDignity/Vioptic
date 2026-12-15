# Created by Vioniqa
import calendar
from datetime import date, datetime, time, timedelta, timezone

TR_TZ = timezone(timedelta(hours=3))


def tr_now() -> datetime:
    return datetime.now(TR_TZ)


def tr_today() -> date:
    return tr_now().date()


def tr_day_bounds_utc(day: date) -> tuple[datetime, datetime]:
    start_tr = datetime.combine(day, time.min, tzinfo=TR_TZ)
    end_tr = start_tr + timedelta(days=1)
    return start_tr.astimezone(timezone.utc), end_tr.astimezone(timezone.utc)


def tr_date_range_bounds_utc(first_day: date, last_day: date) -> tuple[datetime, datetime]:
    start_tr = datetime.combine(first_day, time.min, tzinfo=TR_TZ)
    end_tr = datetime.combine(last_day + timedelta(days=1), time.min, tzinfo=TR_TZ)
    return start_tr.astimezone(timezone.utc), end_tr.astimezone(timezone.utc)


def tr_month_bounds_utc(year: int, month: int) -> tuple[datetime, datetime]:
    last_day_num = calendar.monthrange(year, month)[1]
    return tr_date_range_bounds_utc(date(year, month, 1), date(year, month, last_day_num))


def to_tr_dt(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(TR_TZ)

# Created by Vioniqa
from datetime import datetime, timedelta, timezone
from threading import Lock

MAX_ATTEMPTS_PER_USER_IP = 5
MAX_ATTEMPTS_PER_ACCOUNT = 10
MAX_ATTEMPTS_PER_IP = 15
LOCKOUT_MINUTES = 15
_MAX_TRACKED_BUCKETS = 5000

class _LoginGuard:
    def __init__(self) -> None:
        self._lock = Lock()
        self._user_ip_failures: dict[tuple[str, str], list[datetime]] = {}
        self._account_failures: dict[str, list[datetime]] = {}
        self._ip_failures: dict[str, list[datetime]] = {}

    def _prune(self, timestamps: list[datetime], now: datetime) -> list[datetime]:
        cutoff = now - timedelta(minutes=LOCKOUT_MINUTES)
        return [ts for ts in timestamps if ts > cutoff]

    def _gc_if_needed(self, now: datetime) -> None:
        if len(self._user_ip_failures) > _MAX_TRACKED_BUCKETS:
            for k in list(self._user_ip_failures.keys()):
                kept = self._prune(self._user_ip_failures[k], now)
                if kept:
                    self._user_ip_failures[k] = kept
                else:
                    self._user_ip_failures.pop(k, None)
        if len(self._account_failures) > _MAX_TRACKED_BUCKETS:
            for k in list(self._account_failures.keys()):
                kept = self._prune(self._account_failures[k], now)
                if kept:
                    self._account_failures[k] = kept
                else:
                    self._account_failures.pop(k, None)
        if len(self._ip_failures) > _MAX_TRACKED_BUCKETS:
            for k in list(self._ip_failures.keys()):
                kept = self._prune(self._ip_failures[k], now)
                if kept:
                    self._ip_failures[k] = kept
                else:
                    self._ip_failures.pop(k, None)

    def check_allowed(self, ip: str, username: str) -> tuple[bool, int]:
        now = datetime.now(timezone.utc)
        norm_user = username.strip().lower()
        key = (ip, norm_user)
        with self._lock:
            u_list = self._prune(self._user_ip_failures.get(key, []), now)
            if u_list:
                self._user_ip_failures[key] = u_list
            else:
                self._user_ip_failures.pop(key, None)
            if len(u_list) >= MAX_ATTEMPTS_PER_USER_IP:
                oldest = u_list[0]
                retry_sec = max(1, int((oldest + timedelta(minutes=LOCKOUT_MINUTES) - now).total_seconds()))
                return False, retry_sec

            acc_list = self._prune(self._account_failures.get(norm_user, []), now)
            if acc_list:
                self._account_failures[norm_user] = acc_list
            else:
                self._account_failures.pop(norm_user, None)
            if len(acc_list) >= MAX_ATTEMPTS_PER_ACCOUNT:
                oldest = acc_list[0]
                retry_sec = max(1, int((oldest + timedelta(minutes=LOCKOUT_MINUTES) - now).total_seconds()))
                return False, retry_sec

            ip_list = self._prune(self._ip_failures.get(ip, []), now)
            if ip_list:
                self._ip_failures[ip] = ip_list
            else:
                self._ip_failures.pop(ip, None)
            if len(ip_list) >= MAX_ATTEMPTS_PER_IP:
                oldest = ip_list[0]
                retry_sec = max(1, int((oldest + timedelta(minutes=LOCKOUT_MINUTES) - now).total_seconds()))
                return False, retry_sec

        return True, 0

    def record_failure(self, ip: str, username: str) -> int:
        now = datetime.now(timezone.utc)
        norm_user = username.strip().lower()
        key = (ip, norm_user)
        with self._lock:
            self._gc_if_needed(now)

            u_list = self._prune(self._user_ip_failures.get(key, []), now)
            u_list.append(now)
            self._user_ip_failures[key] = u_list

            acc_list = self._prune(self._account_failures.get(norm_user, []), now)
            acc_list.append(now)
            self._account_failures[norm_user] = acc_list

            ip_list = self._prune(self._ip_failures.get(ip, []), now)
            ip_list.append(now)
            self._ip_failures[ip] = ip_list

            rem_user_ip = max(0, MAX_ATTEMPTS_PER_USER_IP - len(u_list))
            rem_account = max(0, MAX_ATTEMPTS_PER_ACCOUNT - len(acc_list))
            return min(rem_user_ip, rem_account)

    def record_success(self, ip: str, username: str) -> None:
        norm_user = username.strip().lower()
        key = (ip, norm_user)
        with self._lock:
            self._user_ip_failures.pop(key, None)
            self._account_failures.pop(norm_user, None)

class _TokenRevocationStore:
    def __init__(self) -> None:
        self._lock = Lock()
        self._revoked: dict[str, datetime] = {}

    def revoke(self, jti: str, exp_ts: float | int | None = None) -> None:
        if not jti:
            return
        now = datetime.now(timezone.utc)
        expires_at = (
            datetime.fromtimestamp(float(exp_ts), tz=timezone.utc)
            if exp_ts
            else now + timedelta(hours=12)
        )
        with self._lock:
            self._revoked = {k: v for k, v in self._revoked.items() if v > now}
            self._revoked[jti] = expires_at

    def is_revoked(self, jti: str | None) -> bool:
        if not jti:
            return False
        now = datetime.now(timezone.utc)
        with self._lock:
            exp = self._revoked.get(jti)
            if exp is None:
                return False
            if exp <= now:
                self._revoked.pop(jti, None)
                return False
            return True

login_guard = _LoginGuard()
token_revocation = _TokenRevocationStore()

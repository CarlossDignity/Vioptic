# Created by Vioniqa
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from threading import Lock

MAX_ATTEMPTS_PER_USER_IP = 5
MAX_ATTEMPTS_PER_IP = 15
LOCKOUT_MINUTES = 15

class _LoginGuard:
    def __init__(self) -> None:
        self._lock = Lock()
        self._user_ip_failures: dict[tuple[str, str], list[datetime]] = defaultdict(list)
        self._ip_failures: dict[str, list[datetime]] = defaultdict(list)

    def _prune(self, timestamps: list[datetime], now: datetime) -> list[datetime]:
        cutoff = now - timedelta(minutes=LOCKOUT_MINUTES)
        return [ts for ts in timestamps if ts > cutoff]

    def check_allowed(self, ip: str, username: str) -> tuple[bool, int]:
        now = datetime.now(timezone.utc)
        key = (ip, username.strip().lower())
        with self._lock:
            u_list = self._prune(self._user_ip_failures[key], now)
            self._user_ip_failures[key] = u_list
            if len(u_list) >= MAX_ATTEMPTS_PER_USER_IP:
                oldest = u_list[0]
                retry_sec = max(1, int((oldest + timedelta(minutes=LOCKOUT_MINUTES) - now).total_seconds()))
                return False, retry_sec

            ip_list = self._prune(self._ip_failures[ip], now)
            self._ip_failures[ip] = ip_list
            if len(ip_list) >= MAX_ATTEMPTS_PER_IP:
                oldest = ip_list[0]
                retry_sec = max(1, int((oldest + timedelta(minutes=LOCKOUT_MINUTES) - now).total_seconds()))
                return False, retry_sec

        return True, 0

    def record_failure(self, ip: str, username: str) -> int:
        now = datetime.now(timezone.utc)
        key = (ip, username.strip().lower())
        with self._lock:
            u_list = self._prune(self._user_ip_failures[key], now)
            u_list.append(now)
            self._user_ip_failures[key] = u_list

            ip_list = self._prune(self._ip_failures[ip], now)
            ip_list.append(now)
            self._ip_failures[ip] = ip_list
            return max(0, MAX_ATTEMPTS_PER_USER_IP - len(u_list))

    def record_success(self, ip: str, username: str) -> None:
        key = (ip, username.strip().lower())
        with self._lock:
            self._user_ip_failures.pop(key, None)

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

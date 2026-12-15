# Created by Vioniqa
import asyncio
import secrets
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import model_to_dict, record_audit_log
from app.core.config import settings
from app.core.database import AsyncSessionLocal
from app.core.security import hash_password
from app.models.enums import AuditAction, RoundingRule, UserRole
from app.models.models import Branch, Brand, Supplier, SupplierBrand, User


def _resolve_seed_password(env_value: str, env_name: str, username: str) -> str:
    candidate = (env_value or "").strip()
    if candidate:
        if not settings.is_development and len(candidate) < 8:
            raise RuntimeError(
                f"GÜVENLİK HATASI: {env_name} en az 8 karakter olmalıdır."
            )
        return candidate
    if not settings.is_development:
        raise RuntimeError(
            f"GÜVENLİK HATASI: Canlı/staging seed için {env_name} ortam değişkeni zorunludur."
        )
    generated = secrets.token_urlsafe(12)
    print(f"[Renk Optik Seed] Geçici geliştirme parolası ({username}): {generated}")
    return generated


async def seed_database(session: AsyncSession) -> dict[str, int]:
    created_counts = {
        "branches": 0,
        "users": 0,
        "brands": 0,
        "suppliers": 0,
        "supplier_brands": 0,
    }

    seed_branches = [
        {"code": "ATAKUM", "name": "Atakum Şube"},
        {"code": "MEYDAN", "name": "Meydan Şube"},
    ]
    branch_map: dict[str, Branch] = {}
    for br_data in seed_branches:
        res = await session.execute(select(Branch).where(Branch.code == br_data["code"]))
        br = res.scalar_one_or_none()
        if br is None:
            br = Branch(code=br_data["code"], name=br_data["name"], is_active=True)
            session.add(br)
            await session.flush()
            created_counts["branches"] += 1
        branch_map[br.code] = br

    seed_users = [
        {
            "username": "Yigit",
            "email": "yigit@renkoptik.com",
            "full_name": "Yiğit",
            "password_env": settings.SEED_ADMIN_PASSWORD,
            "password_env_name": "SEED_ADMIN_PASSWORD",
            "role": UserRole.ADMIN,
            "branch_code": "ATAKUM",
            "allowed_branch_codes": ["ATAKUM", "MEYDAN"],
        },
        {
            "username": "Atakum",
            "email": "atakum@renkoptik.com",
            "full_name": "Atakum Şube",
            "password_env": settings.SEED_STAFF_PASSWORD,
            "password_env_name": "SEED_STAFF_PASSWORD",
            "role": UserRole.STAFF,
            "branch_code": "ATAKUM",
            "allowed_branch_codes": ["ATAKUM"],
        },
        {
            "username": "Meydan",
            "email": "meydan@renkoptik.com",
            "full_name": "Meydan Şube",
            "password_env": settings.SEED_STAFF_PASSWORD,
            "password_env_name": "SEED_STAFF_PASSWORD",
            "role": UserRole.STAFF,
            "branch_code": "MEYDAN",
            "allowed_branch_codes": ["MEYDAN"],
        },
        {
            "username": "Melek",
            "email": "melek@renkoptik.com",
            "full_name": "Melek",
            "password_env": settings.SEED_MELEK_PASSWORD,
            "password_env_name": "SEED_MELEK_PASSWORD",
            "role": UserRole.STAFF,
            "branch_code": "ATAKUM",
            "allowed_branch_codes": ["ATAKUM", "MEYDAN"],
        },
    ]

    admin_user: User | None = None
    for u_data in seed_users:
        result = await session.execute(select(User).where(User.username == u_data["username"]))
        user = result.scalar_one_or_none()
        target_branch = branch_map[u_data["branch_code"]]
        allowed_ids = [branch_map[c].id for c in u_data["allowed_branch_codes"]]
        if user is None:
            raw_pwd = _resolve_seed_password(
                u_data["password_env"],
                u_data["password_env_name"],
                u_data["username"],
            )
            user = User(
                username=u_data["username"],
                email=u_data["email"],
                full_name=u_data["full_name"],
                hashed_password=hash_password(raw_pwd),
                role=u_data["role"],
                branch_id=target_branch.id,
                allowed_branch_ids=allowed_ids,
                is_active=True,
            )
            session.add(user)
            await session.flush()
            created_counts["users"] += 1
        if user.role == UserRole.ADMIN and admin_user is None:
            admin_user = user

    seed_brands = [
        {
            "name": "Ray-Ban",
            "short_code": "RB",
            "profit_margin_percent": Decimal("20.00"),
            "rounding_rule": RoundingRule.NEAREST_10,
            "aliases": ["RAY-BAN", "RAYBAN", "RB"],
        },
        {
            "name": "Armani Exchange",
            "short_code": "EX",
            "profit_margin_percent": Decimal("30.00"),
            "rounding_rule": RoundingRule.NEAREST_10,
            "aliases": ["ARMANI EXCHANGE", "A|X", "AX", "EX"],
        },
    ]

    brand_map: dict[str, Brand] = {}
    for b_data in seed_brands:
        result = await session.execute(
            select(Brand).where(Brand.short_code == b_data["short_code"])
        )
        brand = result.scalar_one_or_none()
        if brand is None:
            brand = Brand(**b_data)
            session.add(brand)
            await session.flush()
            created_counts["brands"] += 1
            await record_audit_log(
                session,
                action=AuditAction.BRAND_RULE_UPDATE,
                entity_type="Brand",
                entity_id=brand.id,
                user=admin_user,
                new_values=model_to_dict(brand),
                description=f"Başlangıç marka kuralı eklendi: {brand.name} [{brand.short_code}] %{brand.profit_margin_percent}",
            )
        brand_map[brand.short_code] = brand

    sample_vkn = "1111111111"
    sup_res = await session.execute(select(Supplier).where(Supplier.vkn == sample_vkn))
    supplier = sup_res.scalar_one_or_none()
    if supplier is None:
        supplier = Supplier(
            vkn=sample_vkn,
            name="Örnek Optik Distribütör A.Ş.",
            tax_office="Büyük Mükellefler",
            phone="+90 212 000 00 00",
            email="siparis@ornekoptik.com",
            notes="Seed tarafından oluşturulan örnek tedarikçi.",
        )
        session.add(supplier)
        await session.flush()
        created_counts["suppliers"] += 1

    for code, brand in brand_map.items():
        link_res = await session.execute(
            select(SupplierBrand).where(
                SupplierBrand.supplier_id == supplier.id,
                SupplierBrand.brand_id == brand.id,
            )
        )
        if link_res.scalar_one_or_none() is None:
            session.add(
                SupplierBrand(
                    supplier_id=supplier.id,
                    brand_id=brand.id,
                    supplier_brand_code=code,
                    is_primary=True,
                )
            )
            created_counts["supplier_brands"] += 1

    await session.commit()
    return created_counts

async def main() -> None:
    async with AsyncSessionLocal() as session:
        counts = await seed_database(session)
        print(
            "[Renk Optik Seed] Tamamlandı -> "
            f"Branches: +{counts['branches']}, "
            f"Users: +{counts['users']}, "
            f"Brands: +{counts['brands']}, "
            f"Suppliers: +{counts['suppliers']}, "
            f"SupplierBrands: +{counts['supplier_brands']}"
        )

if __name__ == "__main__":
    asyncio.run(main())

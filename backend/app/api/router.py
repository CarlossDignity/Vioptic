# Created by Vioniqa
from fastapi import APIRouter

from app.api.endpoints import (
    audit,
    auth,
    branches,
    brands,
    dashboard,
    data_admin,
    edm,
    invoices,
    lenses,
    marketplaces,
    patients,
    products,
    sales,
    suppliers,
)

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(branches.router)
api_router.include_router(patients.router)
api_router.include_router(audit.router)
api_router.include_router(suppliers.router)
api_router.include_router(brands.router)
api_router.include_router(lenses.router)
api_router.include_router(products.router)
api_router.include_router(invoices.router)
api_router.include_router(sales.router)
api_router.include_router(dashboard.router)
api_router.include_router(data_admin.router)
api_router.include_router(edm.router)
api_router.include_router(marketplaces.router)

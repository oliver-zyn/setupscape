import { getCatalogRepository } from "@/lib/server/repositories";
import { createProductsHandler } from "../handlers";

export const runtime = "nodejs";

export const GET = createProductsHandler(getCatalogRepository);

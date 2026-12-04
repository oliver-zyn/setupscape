import { getCatalogRepository } from "@/lib/server/repositories";
import { createSearchHandler } from "../handlers";

export const runtime = "nodejs";

export const GET = createSearchHandler(getCatalogRepository);

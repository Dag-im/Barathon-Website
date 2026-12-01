-- Product feature bullets shown on the product detail page.
ALTER TABLE "products" ADD COLUMN "features" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- Service process steps and FAQ items (JSON arrays of { title, text } and { question, answerHtml }).
ALTER TABLE "services" ADD COLUMN "faqs" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN "process" JSONB NOT NULL DEFAULT '[]';

-- Brands and products related to a service.
CREATE TABLE "service_brands" (
    "serviceId" UUID NOT NULL,
    "brandId" UUID NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "service_brands_pkey" PRIMARY KEY ("serviceId","brandId")
);

CREATE TABLE "service_products" (
    "serviceId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "service_products_pkey" PRIMARY KEY ("serviceId","productId")
);

ALTER TABLE "service_brands" ADD CONSTRAINT "service_brands_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "services"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "service_brands" ADD CONSTRAINT "service_brands_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "brands"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "service_products" ADD CONSTRAINT "service_products_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "services"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "service_products" ADD CONSTRAINT "service_products_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateRecoveryAndBillingTables1700000004000
  implements MigrationInterface
{
  name = 'CreateRecoveryAndBillingTables1700000004000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "recovery_case_status_enum" AS ENUM (
        'OPEN',
        'IN_PROGRESS',
        'RECOVERED',
        'CLOSED_UNRECOVERED'
      );
    `);

    await queryRunner.query(`
      CREATE TYPE "subscription_plan_tier_enum" AS ENUM (
        'FREE',
        'PREMIUM',
        'FAMILY',
        'BUSINESS',
        'ENTERPRISE'
      );
    `);

    await queryRunner.query(`
      CREATE TYPE "billing_cycle_enum" AS ENUM ('MONTHLY', 'ANNUAL');
    `);

    await queryRunner.query(`
      CREATE TYPE "subscription_status_enum" AS ENUM (
        'PENDING_PAYMENT',
        'ACTIVE',
        'EXPIRED',
        'CANCELLED'
      );
    `);

    await queryRunner.query(`
      CREATE TYPE "payment_provider_enum" AS ENUM (
        'MPESA',
        'EMOLA',
        'MKESH',
        'BANK_CARD',
        'BANK_TRANSFER'
      );
    `);

    await queryRunner.query(`
      CREATE TYPE "payment_status_enum" AS ENUM (
        'PENDING',
        'CONFIRMED',
        'FAILED',
        'CANCELLED'
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "theft_reports" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "device_id" uuid NOT NULL,
        "reporter_user_id" uuid NOT NULL,
        "incident_at" timestamptz NOT NULL,
        "description" text NOT NULL,
        "last_known_location_note" varchar(255),
        "police_report_reference" varchar(120),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_theft_reports_id" PRIMARY KEY ("id"),
        CONSTRAINT "fk_theft_reports_device_id" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_theft_reports_reporter_user_id" FOREIGN KEY ("reporter_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_theft_reports_device_id" ON "theft_reports" ("device_id");
    `);

    await queryRunner.query(`
      CREATE TABLE "recovery_cases" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "case_number" varchar(24) NOT NULL,
        "device_id" uuid NOT NULL,
        "owner_user_id" uuid NOT NULL,
        "theft_report_id" uuid NOT NULL,
        "status" "recovery_case_status_enum" NOT NULL DEFAULT 'OPEN',
        "assigned_operator_user_id" uuid,
        "notes" text,
        "opened_at" timestamptz NOT NULL DEFAULT now(),
        "closed_at" timestamptz,
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_recovery_cases_id" PRIMARY KEY ("id"),
        CONSTRAINT "fk_recovery_cases_device_id" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_recovery_cases_owner_user_id" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_recovery_cases_theft_report_id" FOREIGN KEY ("theft_report_id") REFERENCES "theft_reports"("id") ON DELETE CASCADE
      );
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_recovery_cases_case_number" ON "recovery_cases" ("case_number");
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_recovery_cases_device_id" ON "recovery_cases" ("device_id");
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_recovery_cases_owner_user_id" ON "recovery_cases" ("owner_user_id");
    `);

    await queryRunner.query(`
      CREATE TABLE "plans" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "tier" "subscription_plan_tier_enum" NOT NULL,
        "name" varchar(80) NOT NULL,
        "description" varchar(255) NOT NULL,
        "monthly_price_mzn" integer NOT NULL,
        "annual_price_mzn" integer NOT NULL,
        "max_devices" integer NOT NULL,
        "history_days" integer NOT NULL,
        "includes_recovery_center" boolean NOT NULL DEFAULT true,
        "is_public_checkout" boolean NOT NULL DEFAULT true,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_plans_id" PRIMARY KEY ("id")
      );
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_plans_tier" ON "plans" ("tier");
    `);

    await queryRunner.query(`
      CREATE TABLE "subscriptions" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "plan_id" uuid NOT NULL,
        "billing_cycle" "billing_cycle_enum" NOT NULL DEFAULT 'MONTHLY',
        "status" "subscription_status_enum" NOT NULL DEFAULT 'PENDING_PAYMENT',
        "starts_at" timestamptz,
        "ends_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_subscriptions_id" PRIMARY KEY ("id"),
        CONSTRAINT "fk_subscriptions_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_subscriptions_plan_id" FOREIGN KEY ("plan_id") REFERENCES "plans"("id") ON DELETE RESTRICT
      );
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_subscriptions_user_id" ON "subscriptions" ("user_id");
    `);

    await queryRunner.query(`
      CREATE TABLE "payments" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "subscription_id" uuid NOT NULL,
        "plan_id" uuid NOT NULL,
        "provider" "payment_provider_enum" NOT NULL,
        "amount_mzn" integer NOT NULL,
        "currency" varchar(8) NOT NULL DEFAULT 'MZN',
        "status" "payment_status_enum" NOT NULL DEFAULT 'PENDING',
        "provider_reference" varchar(120) NOT NULL,
        "checkout_metadata" jsonb,
        "confirmed_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_payments_id" PRIMARY KEY ("id"),
        CONSTRAINT "fk_payments_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_payments_subscription_id" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_payments_plan_id" FOREIGN KEY ("plan_id") REFERENCES "plans"("id") ON DELETE RESTRICT
      );
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_payments_user_id" ON "payments" ("user_id");
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_payments_provider_reference" ON "payments" ("provider_reference");
    `);

    // Seed initial commercial plans defined in MobiGuard SRS
    await queryRunner.query(`
      INSERT INTO "plans" (
        "tier",
        "name",
        "description",
        "monthly_price_mzn",
        "annual_price_mzn",
        "max_devices",
        "history_days",
        "includes_recovery_center",
        "is_public_checkout",
        "is_active"
      ) VALUES
        ('FREE', 'MobiGuard Free', '1 dispositivo, localização autorizada básica e histórico de 7 dias.', 0, 0, 1, 7, false, true, true),
        ('PREMIUM', 'MobiGuard Premium', 'Até 3 dispositivos, histórico de 90 dias, alertas e Recovery Center.', 200, 2000, 3, 90, true, true, true),
        ('FAMILY', 'MobiGuard Family', 'Até 5 dispositivos em gestão centralizada e histórico de 90 dias.', 400, 4000, 5, 90, true, true, true),
        ('BUSINESS', 'MobiGuard Business', 'Pacote inicial empresarial para até 15 dispositivos e relatórios.', 500, 5000, 15, 180, true, true, true),
        ('ENTERPRISE', 'MobiGuard Enterprise', 'Contrato personalizado com Android Enterprise e Zero-touch Enrollment.', 0, 0, 1000, 365, true, false, true);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "uq_payments_provider_reference";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_payments_user_id";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "payments";`);

    await queryRunner.query(`DROP INDEX IF EXISTS "idx_subscriptions_user_id";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "subscriptions";`);

    await queryRunner.query(`DROP INDEX IF EXISTS "uq_plans_tier";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "plans";`);

    await queryRunner.query(`DROP INDEX IF EXISTS "idx_recovery_cases_owner_user_id";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_recovery_cases_device_id";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "uq_recovery_cases_case_number";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "recovery_cases";`);

    await queryRunner.query(`DROP INDEX IF EXISTS "idx_theft_reports_device_id";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "theft_reports";`);

    await queryRunner.query(`DROP TYPE IF EXISTS "payment_status_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "payment_provider_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "subscription_status_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "billing_cycle_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "subscription_plan_tier_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "recovery_case_status_enum";`);
  }
}

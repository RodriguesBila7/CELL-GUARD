import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateDevicesAndIdentityTables1700000002000
  implements MigrationInterface
{
  name = 'CreateDevicesAndIdentityTables1700000002000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "device_platform_enum" AS ENUM ('ANDROID', 'IOS');
    `);

    await queryRunner.query(`
      CREATE TYPE "device_business_status_enum" AS ENUM (
        'PENDING',
        'ACTIVE',
        'PROTECTION_ENABLED',
        'STOLEN',
        'RECOVERY_IN_PROGRESS',
        'RECOVERED',
        'SUSPENDED',
        'UNLINKED'
      );
    `);

    await queryRunner.query(`
      CREATE TYPE "device_connectivity_status_enum" AS ENUM ('ONLINE', 'OFFLINE');
    `);

    await queryRunner.query(`
      CREATE TYPE "enrollment_type_enum" AS ENUM (
        'CONSUMER',
        'ANDROID_ENTERPRISE',
        'ZERO_TOUCH'
      );
    `);

    await queryRunner.query(`
      CREATE TYPE "enrollment_status_enum" AS ENUM (
        'PENDING',
        'ENROLLED',
        'REPROVISION_REQUIRED',
        'REVOKED'
      );
    `);

    await queryRunner.query(`
      CREATE TYPE "device_identifier_type_enum" AS ENUM ('IMEI', 'SERIAL_NUMBER');
    `);

    await queryRunner.query(`
      CREATE TYPE "device_key_algorithm_enum" AS ENUM ('ECDSA_P256', 'RSA_2048');
    `);

    await queryRunner.query(`
      CREATE TYPE "device_key_status_enum" AS ENUM ('ACTIVE', 'ROTATED', 'REVOKED');
    `);

    await queryRunner.query(`
      CREATE TABLE "devices" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "device_code" varchar(24) NOT NULL,
        "owner_user_id" uuid NOT NULL,
        "nickname" varchar(80),
        "brand" varchar(60) NOT NULL,
        "model" varchar(80) NOT NULL,
        "platform" "device_platform_enum" NOT NULL DEFAULT 'ANDROID',
        "os_version" varchar(40),
        "app_version" varchar(40),
        "business_status" "device_business_status_enum" NOT NULL DEFAULT 'PENDING',
        "connectivity_status" "device_connectivity_status_enum" NOT NULL DEFAULT 'OFFLINE',
        "enrollment_type" "enrollment_type_enum" NOT NULL DEFAULT 'CONSUMER',
        "tracking_consent" boolean NOT NULL DEFAULT false,
        "tracking_consent_at" timestamptz,
        "last_seen_at" timestamptz,
        "unlinked_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_devices_id" PRIMARY KEY ("id"),
        CONSTRAINT "fk_devices_owner_user_id" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_devices_device_code" ON "devices" ("device_code");
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_devices_owner_user_id" ON "devices" ("owner_user_id");
    `);

    await queryRunner.query(`
      CREATE TABLE "device_identifiers" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "device_id" uuid NOT NULL,
        "identifier_type" "device_identifier_type_enum" NOT NULL,
        "encrypted_value" text NOT NULL,
        "lookup_hash" varchar(64) NOT NULL,
        "masked_value" varchar(64) NOT NULL,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_device_identifiers_id" PRIMARY KEY ("id"),
        CONSTRAINT "fk_device_identifiers_device_id" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE
      );
    `);

    await queryRunner.query(`
      CREATE INDEX "idx_device_identifiers_device_id" ON "device_identifiers" ("device_id");
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_device_identifiers_active_lookup" ON "device_identifiers" ("lookup_hash") WHERE "is_active" = true;
    `);

    await queryRunner.query(`
      CREATE TABLE "device_keys" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "device_id" uuid NOT NULL,
        "key_version" integer NOT NULL,
        "algorithm" "device_key_algorithm_enum" NOT NULL,
        "public_key_pem" text NOT NULL,
        "fingerprint_sha256" varchar(64) NOT NULL,
        "status" "device_key_status_enum" NOT NULL DEFAULT 'ACTIVE',
        "last_verified_at" timestamptz,
        "revoked_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_device_keys_id" PRIMARY KEY ("id"),
        CONSTRAINT "fk_device_keys_device_id" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE
      );
    `);

    await queryRunner.query(`
      CREATE INDEX "idx_device_keys_device_id" ON "device_keys" ("device_id");
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_device_keys_fingerprint" ON "device_keys" ("fingerprint_sha256");
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_device_keys_device_version" ON "device_keys" ("device_id", "key_version");
    `);

    await queryRunner.query(`
      CREATE TABLE "device_challenges" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "device_id" uuid NOT NULL,
        "nonce" varchar(64) NOT NULL,
        "expires_at" timestamptz NOT NULL,
        "consumed_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_device_challenges_id" PRIMARY KEY ("id"),
        CONSTRAINT "fk_device_challenges_device_id" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE
      );
    `);

    await queryRunner.query(`
      CREATE INDEX "idx_device_challenges_device_id" ON "device_challenges" ("device_id");
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_device_challenges_nonce" ON "device_challenges" ("nonce");
    `);

    await queryRunner.query(`
      CREATE TABLE "device_enrollments" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "device_id" uuid NOT NULL,
        "enrollment_type" "enrollment_type_enum" NOT NULL,
        "status" "enrollment_status_enum" NOT NULL DEFAULT 'ENROLLED',
        "enterprise_reference" varchar(160),
        "enrolled_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_device_enrollments_id" PRIMARY KEY ("id"),
        CONSTRAINT "fk_device_enrollments_device_id" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE
      );
    `);

    await queryRunner.query(`
      CREATE INDEX "idx_device_enrollments_device_id" ON "device_enrollments" ("device_id");
    `);

    await queryRunner.query(`
      CREATE TABLE "device_events" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "device_id" uuid NOT NULL,
        "event_type" varchar(80) NOT NULL,
        "actor_user_id" uuid,
        "payload" jsonb,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_device_events_id" PRIMARY KEY ("id"),
        CONSTRAINT "fk_device_events_device_id" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE
      );
    `);

    await queryRunner.query(`
      CREATE INDEX "idx_device_events_device_id" ON "device_events" ("device_id");
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_device_events_type" ON "device_events" ("event_type");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_device_events_type";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_device_events_device_id";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "device_events";`);

    await queryRunner.query(`DROP INDEX IF EXISTS "idx_device_enrollments_device_id";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "device_enrollments";`);

    await queryRunner.query(`DROP INDEX IF EXISTS "uq_device_challenges_nonce";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_device_challenges_device_id";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "device_challenges";`);

    await queryRunner.query(`DROP INDEX IF EXISTS "uq_device_keys_device_version";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_device_keys_fingerprint";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_device_keys_device_id";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "device_keys";`);

    await queryRunner.query(`DROP INDEX IF EXISTS "uq_device_identifiers_active_lookup";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_device_identifiers_device_id";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "device_identifiers";`);

    await queryRunner.query(`DROP INDEX IF EXISTS "idx_devices_owner_user_id";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "uq_devices_device_code";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "devices";`);

    await queryRunner.query(`DROP TYPE IF EXISTS "device_key_status_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "device_key_algorithm_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "device_identifier_type_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "enrollment_status_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "enrollment_type_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "device_connectivity_status_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "device_business_status_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "device_platform_enum";`);
  }
}

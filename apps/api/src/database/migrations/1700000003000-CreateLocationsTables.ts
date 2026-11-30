import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateLocationsTables1700000003000 implements MigrationInterface {
  name = 'CreateLocationsTables1700000003000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "connection_type_enum" AS ENUM ('WIFI', 'MOBILE_DATA', 'OTHER');
    `);

    await queryRunner.query(`
      CREATE TYPE "tracking_profile_enum" AS ENUM ('NORMAL', 'PROTECTION', 'RECOVERY');
    `);

    await queryRunner.query(`
      CREATE TABLE "device_locations" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "device_id" uuid NOT NULL,
        "client_event_id" varchar(64),
        "latitude" double precision NOT NULL,
        "longitude" double precision NOT NULL,
        "accuracy_meters" double precision NOT NULL,
        "altitude_meters" double precision,
        "speed_mps" double precision,
        "heading_degrees" double precision,
        "battery_level" integer,
        "connection_type" "connection_type_enum" NOT NULL DEFAULT 'OTHER',
        "provider" varchar(32) NOT NULL DEFAULT 'fused',
        "recorded_at" timestamptz NOT NULL,
        "received_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_device_locations_id" PRIMARY KEY ("id"),
        CONSTRAINT "fk_device_locations_device_id" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE
      );
    `);

    await queryRunner.query(`
      CREATE INDEX "idx_device_locations_device_id" ON "device_locations" ("device_id");
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_device_locations_device_recorded" ON "device_locations" ("device_id", "recorded_at");
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_device_locations_client_event" ON "device_locations" ("device_id", "client_event_id") WHERE "client_event_id" IS NOT NULL;
    `);

    await queryRunner.query(`
      CREATE TABLE "location_permissions" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "device_id" uuid NOT NULL,
        "consent_granted" boolean NOT NULL DEFAULT false,
        "foreground_permission_granted" boolean NOT NULL DEFAULT false,
        "background_permission_granted" boolean NOT NULL DEFAULT false,
        "gps_enabled" boolean NOT NULL DEFAULT false,
        "connection_type" "connection_type_enum",
        "tracking_profile" "tracking_profile_enum" NOT NULL DEFAULT 'NORMAL',
        "last_status_at" timestamptz NOT NULL,
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_location_permissions_id" PRIMARY KEY ("id"),
        CONSTRAINT "fk_location_permissions_device_id" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE
      );
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_location_permissions_device_id" ON "location_permissions" ("device_id");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "uq_location_permissions_device_id";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "location_permissions";`);

    await queryRunner.query(`DROP INDEX IF EXISTS "uq_device_locations_client_event";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_device_locations_device_recorded";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_device_locations_device_id";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "device_locations";`);

    await queryRunner.query(`DROP TYPE IF EXISTS "tracking_profile_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "connection_type_enum";`);
  }
}

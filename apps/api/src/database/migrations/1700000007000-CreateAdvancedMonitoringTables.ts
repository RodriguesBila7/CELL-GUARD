import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAdvancedMonitoringTables1700000007000
  implements MigrationInterface
{
  name = 'CreateAdvancedMonitoringTables1700000007000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "monitoring_session_type_enum" AS ENUM ('VISUAL', 'AUDIO', 'DUAL');
    `);
    await queryRunner.query(`
      CREATE TYPE "monitoring_session_status_enum" AS ENUM ('ACTIVE', 'STOPPED', 'EXPIRED');
    `);
    await queryRunner.query(`
      CREATE TYPE "media_capture_type_enum" AS ENUM ('PHOTO_FRONT', 'PHOTO_REAR', 'AUDIO_CLIP');
    `);
    await queryRunner.query(`
      CREATE TYPE "camera_lens_enum" AS ENUM ('FRONT', 'REAR');
    `);
    await queryRunner.query(`
      CREATE TYPE "remote_command_type_enum" AS ENUM (
        'REMOTE_LOCK',
        'AUDIBLE_ALARM',
        'LOCK_SCREEN_MESSAGE',
        'DATA_PROTECTION',
        'REMOTE_WIPE'
      );
    `);
    await queryRunner.query(`
      CREATE TYPE "remote_command_status_enum" AS ENUM (
        'PENDING',
        'DELIVERED',
        'EXECUTED',
        'REJECTED',
        'CANCELLED'
      );
    `);
    await queryRunner.query(`
      CREATE TYPE "security_alert_type_enum" AS ENUM (
        'SIM_CHANGED',
        'CONNECTION_LOST',
        'STATUS_CHANGE',
        'PERMISSION_REVOKED',
        'REMOTE_COMMAND_ISSUED',
        'MEDIA_SESSION_AUTHORIZED'
      );
    `);
    await queryRunner.query(`
      CREATE TYPE "security_alert_severity_enum" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');
    `);
    await queryRunner.query(`
      CREATE TYPE "security_alert_status_enum" AS ENUM ('OPEN', 'ACKNOWLEDGED', 'RESOLVED');
    `);

    await queryRunner.query(`
      CREATE TABLE "monitoring_sessions" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "device_id" uuid NOT NULL,
        "owner_user_id" uuid NOT NULL,
        "session_type" "monitoring_session_type_enum" NOT NULL,
        "status" "monitoring_session_status_enum" NOT NULL DEFAULT 'ACTIVE',
        "consent_confirmed" boolean NOT NULL DEFAULT false,
        "consent_statement" varchar(255) NOT NULL,
        "active_indicator" varchar(40) NOT NULL,
        "started_at" timestamptz NOT NULL DEFAULT now(),
        "expires_at" timestamptz NOT NULL,
        "ended_at" timestamptz,
        CONSTRAINT "pk_monitoring_sessions_id" PRIMARY KEY ("id"),
        CONSTRAINT "fk_monitoring_sessions_device_id" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_monitoring_sessions_owner_user_id" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_monitoring_sessions_device_id" ON "monitoring_sessions" ("device_id");
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_monitoring_sessions_device_status" ON "monitoring_sessions" ("device_id", "status");
    `);

    await queryRunner.query(`
      CREATE TABLE "device_media_captures" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "device_id" uuid NOT NULL,
        "session_id" uuid,
        "captured_by_user_id" uuid,
        "capture_type" "media_capture_type_enum" NOT NULL,
        "lens" "camera_lens_enum",
        "mime_type" varchar(64) NOT NULL,
        "file_size_bytes" integer NOT NULL,
        "duration_seconds" integer,
        "checksum_sha256" varchar(64) NOT NULL,
        "data_url" text NOT NULL,
        "indicator_displayed" boolean NOT NULL DEFAULT true,
        "notes" varchar(280),
        "captured_at" timestamptz NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_device_media_captures_id" PRIMARY KEY ("id"),
        CONSTRAINT "fk_device_media_captures_device_id" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_device_media_captures_session_id" FOREIGN KEY ("session_id") REFERENCES "monitoring_sessions"("id") ON DELETE SET NULL,
        CONSTRAINT "fk_device_media_captures_user_id" FOREIGN KEY ("captured_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL
      );
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_device_media_captures_device_id" ON "device_media_captures" ("device_id");
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_device_media_captures_device_captured" ON "device_media_captures" ("device_id", "captured_at");
    `);

    await queryRunner.query(`
      CREATE TABLE "device_remote_commands" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "device_id" uuid NOT NULL,
        "issued_by_user_id" uuid NOT NULL,
        "command_type" "remote_command_type_enum" NOT NULL,
        "status" "remote_command_status_enum" NOT NULL DEFAULT 'PENDING',
        "payload" jsonb,
        "acknowledged_at" timestamptz,
        "executed_at" timestamptz,
        "failure_reason" varchar(280),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_device_remote_commands_id" PRIMARY KEY ("id"),
        CONSTRAINT "fk_device_remote_commands_device_id" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_device_remote_commands_user_id" FOREIGN KEY ("issued_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_device_remote_commands_device_id" ON "device_remote_commands" ("device_id");
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_device_remote_commands_device_status" ON "device_remote_commands" ("device_id", "status");
    `);

    await queryRunner.query(`
      CREATE TABLE "device_sim_profiles" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "device_id" uuid NOT NULL,
        "sim_slot_index" integer NOT NULL DEFAULT 0,
        "carrier_name" varchar(80) NOT NULL,
        "country_iso" varchar(8),
        "iccid_masked" varchar(32) NOT NULL,
        "sim_fingerprint_sha256" varchar(64) NOT NULL,
        "sim_state" varchar(32) NOT NULL DEFAULT 'READY',
        "change_detected_count" integer NOT NULL DEFAULT 0,
        "last_changed_at" timestamptz,
        "last_reported_at" timestamptz NOT NULL,
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_device_sim_profiles_id" PRIMARY KEY ("id"),
        CONSTRAINT "fk_device_sim_profiles_device_id" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE
      );
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_device_sim_profiles_device_id" ON "device_sim_profiles" ("device_id");
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_device_sim_profiles_device_slot" ON "device_sim_profiles" ("device_id", "sim_slot_index");
    `);

    await queryRunner.query(`
      CREATE TABLE "device_security_alerts" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "device_id" uuid NOT NULL,
        "owner_user_id" uuid NOT NULL,
        "alert_type" "security_alert_type_enum" NOT NULL,
        "severity" "security_alert_severity_enum" NOT NULL,
        "status" "security_alert_status_enum" NOT NULL DEFAULT 'OPEN',
        "title" varchar(140) NOT NULL,
        "description" text NOT NULL,
        "metadata" jsonb,
        "acknowledged_at" timestamptz,
        "resolved_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_device_security_alerts_id" PRIMARY KEY ("id"),
        CONSTRAINT "fk_device_security_alerts_device_id" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_device_security_alerts_owner_id" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_device_security_alerts_device_id" ON "device_security_alerts" ("device_id");
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_device_security_alerts_owner_id" ON "device_security_alerts" ("owner_user_id");
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_device_security_alerts_device_created" ON "device_security_alerts" ("device_id", "created_at");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_device_security_alerts_device_created";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_device_security_alerts_owner_id";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_device_security_alerts_device_id";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "device_security_alerts";`);

    await queryRunner.query(`DROP INDEX IF EXISTS "uq_device_sim_profiles_device_slot";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_device_sim_profiles_device_id";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "device_sim_profiles";`);

    await queryRunner.query(`DROP INDEX IF EXISTS "idx_device_remote_commands_device_status";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_device_remote_commands_device_id";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "device_remote_commands";`);

    await queryRunner.query(`DROP INDEX IF EXISTS "idx_device_media_captures_device_captured";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_device_media_captures_device_id";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "device_media_captures";`);

    await queryRunner.query(`DROP INDEX IF EXISTS "idx_monitoring_sessions_device_status";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_monitoring_sessions_device_id";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "monitoring_sessions";`);

    await queryRunner.query(`DROP TYPE IF EXISTS "security_alert_status_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "security_alert_severity_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "security_alert_type_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "remote_command_status_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "remote_command_type_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "camera_lens_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "media_capture_type_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "monitoring_session_status_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "monitoring_session_type_enum";`);
  }
}

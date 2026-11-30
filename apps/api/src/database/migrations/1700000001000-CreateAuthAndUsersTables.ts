import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAuthAndUsersTables1700000001000 implements MigrationInterface {
  name = 'CreateAuthAndUsersTables1700000001000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "user_role_enum" AS ENUM (
        'OWNER',
        'PREMIUM_CUSTOMER',
        'ADMIN',
        'SUPPORT_OPERATOR',
        'SUPER_ADMIN'
      );
    `);

    await queryRunner.query(`
      CREATE TYPE "user_status_enum" AS ENUM (
        'PENDING_VERIFICATION',
        'ACTIVE',
        'SUSPENDED'
      );
    `);

    await queryRunner.query(`
      CREATE TYPE "otp_purpose_enum" AS ENUM (
        'PHONE_VERIFICATION',
        'PASSWORD_RESET'
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "users" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "full_name" varchar(120) NOT NULL,
        "phone_number" varchar(32) NOT NULL,
        "email" varchar(255),
        "password_hash" varchar(255) NOT NULL,
        "role" "user_role_enum" NOT NULL DEFAULT 'OWNER',
        "status" "user_status_enum" NOT NULL DEFAULT 'PENDING_VERIFICATION',
        "phone_verified_at" timestamptz,
        "last_login_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_users_id" PRIMARY KEY ("id")
      );
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_users_phone_number" ON "users" ("phone_number");
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_users_email" ON "users" ("email") WHERE "email" IS NOT NULL;
    `);

    await queryRunner.query(`
      CREATE TABLE "refresh_tokens" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "family_id" uuid NOT NULL,
        "token_hash" varchar(64) NOT NULL,
        "expires_at" timestamptz NOT NULL,
        "revoked_at" timestamptz,
        "replaced_by_token_id" uuid,
        "user_agent" varchar(255),
        "ip_address" varchar(64),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_refresh_tokens_id" PRIMARY KEY ("id"),
        CONSTRAINT "fk_refresh_tokens_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
      );
    `);

    await queryRunner.query(`
      CREATE INDEX "idx_refresh_tokens_user_id" ON "refresh_tokens" ("user_id");
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_refresh_tokens_family_id" ON "refresh_tokens" ("family_id");
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_refresh_tokens_token_hash" ON "refresh_tokens" ("token_hash");
    `);

    await queryRunner.query(`
      CREATE TABLE "phone_verifications" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "phone_number" varchar(32) NOT NULL,
        "purpose" "otp_purpose_enum" NOT NULL,
        "code_hash" varchar(64) NOT NULL,
        "attempts" integer NOT NULL DEFAULT 0,
        "max_attempts" integer NOT NULL DEFAULT 5,
        "expires_at" timestamptz NOT NULL,
        "consumed_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_phone_verifications_id" PRIMARY KEY ("id"),
        CONSTRAINT "fk_phone_verifications_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
      );
    `);

    await queryRunner.query(`
      CREATE INDEX "idx_phone_verifications_user_id" ON "phone_verifications" ("user_id");
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_phone_verifications_phone_purpose" ON "phone_verifications" ("phone_number", "purpose");
    `);

    await queryRunner.query(`
      CREATE TABLE "audit_logs" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "actor_user_id" uuid,
        "action" varchar(80) NOT NULL,
        "resource_type" varchar(60) NOT NULL,
        "resource_id" varchar(120),
        "ip_address" varchar(64),
        "user_agent" varchar(255),
        "metadata" jsonb,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_audit_logs_id" PRIMARY KEY ("id")
      );
    `);

    await queryRunner.query(`
      CREATE INDEX "idx_audit_logs_actor_user_id" ON "audit_logs" ("actor_user_id");
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_audit_logs_action" ON "audit_logs" ("action");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_audit_logs_action";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_audit_logs_actor_user_id";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "audit_logs";`);

    await queryRunner.query(`DROP INDEX IF EXISTS "idx_phone_verifications_phone_purpose";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_phone_verifications_user_id";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "phone_verifications";`);

    await queryRunner.query(`DROP INDEX IF EXISTS "uq_refresh_tokens_token_hash";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_refresh_tokens_family_id";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_refresh_tokens_user_id";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "refresh_tokens";`);

    await queryRunner.query(`DROP INDEX IF EXISTS "uq_users_email";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "uq_users_phone_number";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "users";`);

    await queryRunner.query(`DROP TYPE IF EXISTS "otp_purpose_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "user_status_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "user_role_enum";`);
  }
}

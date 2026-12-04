import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddLocationNotes1700000006000 implements MigrationInterface {
  name = 'AddLocationNotes1700000006000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "device_locations"
      ADD COLUMN IF NOT EXISTS "notes" varchar(280);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "device_locations"
      DROP COLUMN IF EXISTS "notes";
    `);
  }
}

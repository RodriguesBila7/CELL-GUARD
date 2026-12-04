import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddRemoteMediaCommandTypes1700000008000
  implements MigrationInterface
{
  name = 'AddRemoteMediaCommandTypes1700000008000';
  public transaction = false;

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TYPE "remote_command_type_enum"
      ADD VALUE IF NOT EXISTS 'CAPTURE_PHOTO_FRONT';
    `);
    await queryRunner.query(`
      ALTER TYPE "remote_command_type_enum"
      ADD VALUE IF NOT EXISTS 'CAPTURE_PHOTO_REAR';
    `);
    await queryRunner.query(`
      ALTER TYPE "remote_command_type_enum"
      ADD VALUE IF NOT EXISTS 'RECORD_AUDIO';
    `);
  }

  public async down(): Promise<void> {
    // PostgreSQL enum values cannot be safely dropped inline without type recreation.
  }
}

import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddDeviceNetworkGeneration1700000005000
  implements MigrationInterface
{
  name = 'AddDeviceNetworkGeneration1700000005000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "devices"
      ADD COLUMN IF NOT EXISTS "network_generation" varchar(16);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "devices"
      DROP COLUMN IF EXISTS "network_generation";
    `);
  }
}

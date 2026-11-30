import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitExtensions1700000000000 implements MigrationInterface {
  name = 'InitExtensions1700000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "pgcrypto";');
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // Keep shared extensions intact on rollback to avoid breaking dependent schemas.
  }
}

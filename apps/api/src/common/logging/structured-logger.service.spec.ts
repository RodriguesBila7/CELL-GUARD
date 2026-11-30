import { StructuredLoggerService } from './structured-logger.service';

describe('StructuredLoggerService', () => {
  it('formats log output as valid JSON with context and metadata', () => {
    const logger = new StructuredLoggerService('debug');
    const serialized = logger.formatRecord('info', 'Server ready', 'Bootstrap', {
      port: 3000,
    });
    const parsed = JSON.parse(serialized) as {
      level: string;
      context: string;
      message: string;
      metadata: { port: number };
      timestamp: string;
    };

    expect(parsed.level).toBe('info');
    expect(parsed.context).toBe('Bootstrap');
    expect(parsed.message).toBe('Server ready');
    expect(parsed.metadata).toEqual({ port: 3000 });
    expect(typeof parsed.timestamp).toBe('string');
  });

  it('suppresses logs below configured minimum log level', () => {
    const stdoutSpy = jest
      .spyOn(process.stdout, 'write')
      .mockImplementation(() => true);
    const logger = new StructuredLoggerService('warn');

    logger.log('Should be filtered out', 'Test');
    expect(stdoutSpy).not.toHaveBeenCalled();

    logger.warn('Should be logged', 'Test');
    expect(stdoutSpy).toHaveBeenCalledTimes(1);

    stdoutSpy.mockRestore();
  });
});

const RateLimiter = require('./rate-limiter');

describe('RateLimiter', () => {
  let rateLimiter;

  beforeEach(() => {
    // Создаем новый RateLimiter перед каждым тестом
    rateLimiter = new RateLimiter(10, 1000); // 10 запросов в секунду
  });

  describe('constructor', () => {
    it('должен инициализироваться с параметрами по умолчанию', () => {
      const limiter = new RateLimiter();
      expect(limiter.maxRequests).toBe(100);
      expect(limiter.windowMs).toBe(60000);
    });

    it('должен инициализироваться с кастомными параметрами', () => {
      expect(rateLimiter.maxRequests).toBe(10);
      expect(rateLimiter.windowMs).toBe(1000);
    });

    it('должен создавать пустую Map для запросов', () => {
      expect(rateLimiter.requests).toBeInstanceOf(Map);
      expect(rateLimiter.requests.size).toBe(0);
    });
  });

  describe('check', () => {
    it('должен разрешать запросы в пределах лимита', () => {
      const result = rateLimiter.check('test-identifier');
      
      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(9);
      expect(result.resetTime).toBeDefined();
    });

    it('должен уменьшать remaining с каждым запросом', () => {
      const result1 = rateLimiter.check('test-identifier');
      const result2 = rateLimiter.check('test-identifier');
      const result3 = rateLimiter.check('test-identifier');
      
      expect(result1.remaining).toBe(9);
      expect(result2.remaining).toBe(8);
      expect(result3.remaining).toBe(7);
    });

    it('должен отклонять запросы при превышении лимита', () => {
      // Делаем 10 запросов (максимум)
      for (let i = 0; i < 10; i++) {
        const result = rateLimiter.check('test-identifier');
        expect(result.allowed).toBe(true);
      }

      // 11-й запрос должен быть отклонен
      const result = rateLimiter.check('test-identifier');
      expect(result.allowed).toBe(false);
      expect(result.remaining).toBe(0);
      expect(result.resetTime).toBeDefined();
    });

    it('должен сбрасывать счетчик после истечения временного окна', (done) => {
      const limiter = new RateLimiter(5, 100); // 5 запросов за 100мс

      // Делаем 5 запросов (максимум)
      for (let i = 0; i < 5; i++) {
        const result = limiter.check('test-identifier');
        expect(result.allowed).toBe(true);
      }

      // 6-й запрос должен быть отклонен
      let result = limiter.check('test-identifier');
      expect(result.allowed).toBe(false);

      // Ждем окончания временного окна
      setTimeout(() => {
        result = limiter.check('test-identifier');
        expect(result.allowed).toBe(true);
        expect(result.remaining).toBe(4);
        done();
      }, 150);
    });

    it('должен обрабатывать разные идентификаторы независимо', () => {
      const result1 = rateLimiter.check('identifier-1');
      const result2 = rateLimiter.check('identifier-2');
      const result3 = rateLimiter.check('identifier-3');

      expect(result1.remaining).toBe(9);
      expect(result2.remaining).toBe(9);
      expect(result3.remaining).toBe(9);
    });

    it('должен возвращать корректный resetTime', () => {
      const now = Date.now();
      const result = rateLimiter.check('test-identifier');

      expect(result.resetTime).toBeGreaterThanOrEqual(now + 1000);
      expect(result.resetTime).toBeLessThan(now + 1100);
    });

    it('должен создавать новую запись для нового идентификатора', () => {
      expect(rateLimiter.requests.size).toBe(0);
      
      rateLimiter.check('new-identifier');
      
      expect(rateLimiter.requests.size).toBe(1);
      expect(rateLimiter.requests.has('new-identifier')).toBe(true);
    });

    it('должен очищать старые запросы за пределами временного окна', (done) => {
      const limiter = new RateLimiter(10, 200); // 10 запросов за 200мс

      // Делаем 5 запросов
      for (let i = 0; i < 5; i++) {
        limiter.check('test-identifier');
      }

      // Ждем 150мс (в пределах окна)
      setTimeout(() => {
        let result = limiter.check('test-identifier');
        expect(result.remaining).toBe(4); // 5 сделано, 4 осталось

        // Ждем еще 100мс (за пределами окна)
        setTimeout(() => {
          result = limiter.check('test-identifier');
          expect(result.remaining).toBe(9); // Только текущий запрос
          done();
        }, 100);
      }, 150);
    });
  });

  describe('reset', () => {
    it('должен сбрасывать лимит для конкретного идентификатора', () => {
      // Делаем 5 запросов
      for (let i = 0; i < 5; i++) {
        rateLimiter.check('test-identifier');
      }

      // Сбрасываем
      rateLimiter.reset('test-identifier');

      // Проверяем, что лимит сброшен
      const result = rateLimiter.check('test-identifier');
      expect(result.remaining).toBe(9);
    });

    it('должен удалять запись идентификатора из Map', () => {
      rateLimiter.check('test-identifier');
      expect(rateLimiter.requests.has('test-identifier')).toBe(true);

      rateLimiter.reset('test-identifier');
      expect(rateLimiter.requests.has('test-identifier')).toBe(false);
    });

    it('не должен вызывать ошибку при сбросе несуществующего идентификатора', () => {
      expect(() => {
        rateLimiter.reset('non-existent-identifier');
      }).not.toThrow();
    });
  });

  describe('resetAll', () => {
    it('должен сбрасывать все лимиты', () => {
      // Делаем запросы для разных идентификаторов
      rateLimiter.check('identifier-1');
      rateLimiter.check('identifier-2');
      rateLimiter.check('identifier-3');

      expect(rateLimiter.requests.size).toBe(3);

      // Сбрасываем все
      rateLimiter.resetAll();

      expect(rateLimiter.requests.size).toBe(0);
    });

    it('должен очищать Map', () => {
      rateLimiter.check('test-identifier');
      rateLimiter.resetAll();

      expect(rateLimiter.requests.size).toBe(0);
    });
  });

  describe('getStats', () => {
    it('должен возвращать null для несуществующего идентификатора', () => {
      const stats = rateLimiter.getStats('non-existent-identifier');
      expect(stats).toBeNull();
    });

    it('должен возвращать статистику для существующего идентификатора', () => {
      rateLimiter.check('test-identifier');
      rateLimiter.check('test-identifier');
      rateLimiter.check('test-identifier');

      const stats = rateLimiter.getStats('test-identifier');

      expect(stats).toBeDefined();
      expect(stats.count).toBe(3);
      expect(stats.remaining).toBe(7);
      expect(stats.resetTime).toBeDefined();
      expect(stats.resetIn).toBeGreaterThanOrEqual(0);
    });

    it('должен возвращать корректный resetIn', () => {
      const result = rateLimiter.check('test-identifier');
      const stats = rateLimiter.getStats('test-identifier');

      expect(stats.resetIn).toBeGreaterThanOrEqual(0);
      expect(stats.resetIn).toBeLessThanOrEqual(1);
    });
  });

  describe('getAllStats', () => {
    it('должен возвращать пустой массив при отсутствии записей', () => {
      const stats = rateLimiter.getAllStats();
      expect(stats).toEqual([]);
    });

    it('должен возвращать статистику для всех идентификаторов', () => {
      rateLimiter.check('identifier-1');
      rateLimiter.check('identifier-2');
      rateLimiter.check('identifier-3');

      const stats = rateLimiter.getAllStats();

      expect(stats.length).toBe(3);
      expect(stats[0].identifier).toBeDefined();
      expect(stats[0].count).toBeDefined();
      expect(stats[0].remaining).toBeDefined();
      expect(stats[0].resetTime).toBeDefined();
      expect(stats[0].resetIn).toBeDefined();
    });

    it('должен возвращать корректную статистику для каждого идентификатора', () => {
      rateLimiter.check('identifier-1');
      rateLimiter.check('identifier-1');
      rateLimiter.check('identifier-2');

      const stats = rateLimiter.getAllStats();

      const id1Stats = stats.find(s => s.identifier === 'identifier-1');
      const id2Stats = stats.find(s => s.identifier === 'identifier-2');

      expect(id1Stats.count).toBe(2);
      expect(id1Stats.remaining).toBe(8);
      expect(id2Stats.count).toBe(1);
      expect(id2Stats.remaining).toBe(9);
    });
  });

  describe('cleanup', () => {
    it('должен удалять устаревшие записи', (done) => {
      const limiter = new RateLimiter(10, 100); // 10 запросов за 100мс

      // Делаем запрос
      limiter.check('test-identifier');

      expect(limiter.requests.size).toBe(1);

      // Ждем окончания временного окна
      setTimeout(() => {
        limiter.cleanup();

        expect(limiter.requests.size).toBe(0);
        done();
      }, 150);
    });

    it('должен сохранять активные записи', (done) => {
      const limiter = new RateLimiter(10, 200); // 10 запросов за 200мс

      // Делаем запрос
      limiter.check('test-identifier');

      // Ждем 100мс (в пределах окна)
      setTimeout(() => {
        limiter.cleanup();

        expect(limiter.requests.size).toBe(1);
        done();
      }, 100);
    });

    it('не должен вызывать ошибку при очистке пустого RateLimiter', () => {
      expect(() => {
        rateLimiter.cleanup();
      }).not.toThrow();
    });

    it('должен очищать старые запросы за пределами временного окна', (done) => {
      const limiter = new RateLimiter(10, 300); // 10 запросов за 300мс

      // Делаем 5 запросов
      for (let i = 0; i < 5; i++) {
        limiter.check('test-identifier');
      }

      // Ждем 200мс (в пределах окна)
      setTimeout(() => {
        const stats = limiter.getStats('test-identifier');
        expect(stats).not.toBeNull();
        expect(stats.count).toBe(5);

        // Ждем еще 150мс (за пределами окна)
        setTimeout(() => {
          limiter.cleanup();
          const newStats = limiter.getStats('test-identifier');
          // После cleanup запись должна быть удалена, так как все запросы устарели
          expect(newStats).toBeNull();
          done();
        }, 150);
      }, 200);
    });
  });

  describe('интеграционные тесты', () => {
    it('должен корректно работать с множественными идентификаторами и временными окнами', (done) => {
      const limiter = new RateLimiter(5, 200); // 5 запросов за 200мс

      // Делаем запросы для разных идентификаторов
      for (let i = 0; i < 3; i++) {
        limiter.check('id-1');
        limiter.check('id-2');
      }

      const stats1 = limiter.getStats('id-1');
      const stats2 = limiter.getStats('id-2');

      expect(stats1.count).toBe(3);
      expect(stats2.count).toBe(3);

      // Ждем окончания временного окна
      setTimeout(() => {
        limiter.cleanup();

        const newStats1 = limiter.getStats('id-1');
        const newStats2 = limiter.getStats('id-2');

        expect(newStats1).toBeNull();
        expect(newStats2).toBeNull();
        done();
      }, 250);
    });

    it('должен корректно обрабатывать сброс в середине временного окна', () => {
      // Делаем 5 запросов
      for (let i = 0; i < 5; i++) {
        rateLimiter.check('test-identifier');
      }

      // После 5 запросов remaining = 10 - 5 = 5
      let result = rateLimiter.check('test-identifier');
      expect(result.remaining).toBe(4); // 6-й запрос, remaining = 10 - 6 = 4

      // Сбрасываем
      rateLimiter.reset('test-identifier');

      // После сброса первый запрос должен иметь remaining = 9
      result = rateLimiter.check('test-identifier');
      expect(result.remaining).toBe(9);
    });
  });
});

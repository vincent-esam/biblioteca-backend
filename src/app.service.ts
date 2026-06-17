import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getHealth() {
    return {
      name: 'biblioteca-esam-api',
      status: 'ok',
      timestamp: new Date().toISOString(),
      modules: ['auth', 'users', 'catalog', 'materials', 'authors', 'categories', 'shelf', 'loans', 'reader'],
    };
  }
}

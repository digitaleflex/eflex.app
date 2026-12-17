import { describe, expect, it } from 'vitest';
import { detect } from '../src/index.js';
import { makeSnapshot } from './fixtures.js';

describe('python realworld', () => {
  it('FastAPI minimal (requirements + main.py)', () => {
    const result = detect(makeSnapshot({
      'requirements.txt': 'fastapi==0.115.0\nuvicorn[standard]==0.30.0\n',
      'main.py': 'from fastapi import FastAPI\napp = FastAPI()\n',
    }));

    expect(result.framework).toBe('python');
    expect(result.plan?.runtime).toMatch(/^python@/);
    expect(result.plan?.start).toContain('uvicorn');
    expect(result.plan?.port).toBe(8000);
    expect(result.plan?.deployability).toBe('single-service-generated');
  });

  it('Django (manage.py + gunicorn) produit une commande gunicorn', () => {
    const result = detect(makeSnapshot({
      'manage.py': '#!/usr/bin/env python\n',
      'requirements.txt': 'Django==5.0.6\ngunicorn==22.0.0\n',
      'myproject/settings.py': 'SECRET_KEY = "x"\n',
      'myproject/wsgi.py': 'application = None\n',
    }));

    expect(result.plan?.framework).toBe('python');
    expect(result.plan?.start).toContain('gunicorn');
    expect(result.plan?.deployability).toBe('single-service-generated');
    expect(result.plan?.port).toBe(8000);
  });
  it('Django ASGI (uvicorn + asgi.py) utilise uvicorn', () => {
    const result = detect(makeSnapshot({
      'manage.py': '#!/usr/bin/env python\n',
      'requirements.txt': 'Django==5.0.6\nuvicorn==0.30.0\n',
      'myproject/settings.py': 'SECRET_KEY = "x"\n',
      'myproject/asgi.py': 'application = None\n',
      'myproject/wsgi.py': 'application = None\n',
    }));

    expect(result.plan?.framework).toBe('python');
    expect(result.plan?.start).toContain('uvicorn');
    expect(result.plan?.start).toContain('asgi:application');
    expect(result.plan?.deployability).toBe('single-service-generated');
  });
});

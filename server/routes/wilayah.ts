import { Router, type Request, type Response } from 'express';

const BASE_URL = 'https://www.emsifa.com/api-wilayah-indonesia/v2';

export function createWilayahRouter(): Router {
  const router = Router();

  router.get('/provinces', async (_req: Request, res: Response) => {
    try {
      const response = await fetch(`${BASE_URL}/provinces.json`);
      if (!response.ok) throw new Error('Failed to fetch provinces from emsifa');
      const data = await response.json();
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to fetch provinces' });
    }
  });

  router.get('/regencies/:provinceId', async (req: Request, res: Response) => {
    try {
      const { provinceId } = req.params;
      const response = await fetch(`${BASE_URL}/regencies/${provinceId}.json`);
      if (!response.ok) throw new Error('Failed to fetch regencies from emsifa');
      const data = await response.json();
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to fetch regencies' });
    }
  });

  router.get('/districts/:regencyId', async (req: Request, res: Response) => {
    try {
      const { regencyId } = req.params;
      const response = await fetch(`${BASE_URL}/districts/${regencyId}.json`);
      if (!response.ok) throw new Error('Failed to fetch districts from emsifa');
      const data = await response.json();
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to fetch districts' });
    }
  });

  router.get('/villages/:districtId', async (req: Request, res: Response) => {
    try {
      const { districtId } = req.params;
      const response = await fetch(`${BASE_URL}/villages/${districtId}.json`);
      if (!response.ok) throw new Error('Failed to fetch villages from emsifa');
      const data = await response.json();
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to fetch villages' });
    }
  });

  return router;
}

'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  fetchTemplateVersions,
  fetchTemplateItems,
  fetchActiveVersion,
  createTemplateVersion,
  activateTemplateVersion,
  compareVersions,
  TemplateVersion,
  TemplateItem,
  CreateVersionParams,
  ActivateVersionParams,
  VersionComparison,
} from './api';

// ============================================================================
// useTemplateVersions Hook
// ============================================================================

export function useTemplateVersions(templateSeq: number, companySeq?: number) {
  const [versions, setVersions] = useState<TemplateVersion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchTemplateVersions(templateSeq, companySeq);
      setVersions(data);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Unknown error'));
    } finally {
      setLoading(false);
    }
  }, [templateSeq, companySeq]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { versions, loading, error, refresh };
}

// ============================================================================
// useTemplateItems Hook
// ============================================================================

export function useTemplateItems(
  templateSeq: number,
  versionNo?: number,
  companySeq?: number,
) {
  const [items, setItems] = useState<TemplateItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchTemplateItems(templateSeq, versionNo, companySeq);
      setItems(data);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Unknown error'));
    } finally {
      setLoading(false);
    }
  }, [templateSeq, versionNo, companySeq]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { items, loading, error, refresh };
}

// ============================================================================
// useActiveVersion Hook
// ============================================================================

export function useActiveVersion(
  templateSeq: number,
  referenceDate?: string,
  companySeq?: number,
) {
  const [activeVersionNo, setActiveVersionNo] = useState<number>(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setError(null);
      try {
        const versionNo = await fetchActiveVersion(
          templateSeq,
          referenceDate,
          companySeq,
        );
        setActiveVersionNo(versionNo);
      } catch (err) {
        setError(err instanceof Error ? err : new Error('Unknown error'));
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [templateSeq, referenceDate, companySeq]);

  return { activeVersionNo, loading, error };
}

// ============================================================================
// useVersionComparison Hook
// ============================================================================

export function useVersionComparison(
  templateSeq: number,
  fromVersion: number,
  toVersion: number,
  companySeq?: number,
) {
  const [comparison, setComparison] = useState<VersionComparison | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      if (!fromVersion || !toVersion) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const data = await compareVersions(
          templateSeq,
          fromVersion,
          toVersion,
          companySeq,
        );
        setComparison(data);
      } catch (err) {
        setError(err instanceof Error ? err : new Error('Unknown error'));
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [templateSeq, fromVersion, toVersion, companySeq]);

  return { comparison, loading, error };
}

// ============================================================================
// useTemplateVersionMutations Hook
// ============================================================================

export function useTemplateVersionMutations(templateSeq: number) {
  const [creating, setCreating] = useState(false);
  const [activating, setActivating] = useState(false);

  const create = useCallback(
    async (params: CreateVersionParams) => {
      setCreating(true);
      try {
        const result = await createTemplateVersion(templateSeq, params);
        return result;
      } finally {
        setCreating(false);
      }
    },
    [templateSeq],
  );

  const activate = useCallback(
    async (versionNo: number, params: ActivateVersionParams) => {
      setActivating(true);
      try {
        const result = await activateTemplateVersion(
          templateSeq,
          versionNo,
          params,
        );
        return result;
      } finally {
        setActivating(false);
      }
    },
    [templateSeq],
  );

  return {
    create,
    activate,
    creating,
    activating,
  };
}

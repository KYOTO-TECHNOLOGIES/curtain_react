import { useState, useCallback, useEffect } from 'react';

const DEFAULT_PAGE_SIZE = 10;

interface UsePaginationOptions {
  /** Initial page size (default: 10) */
  initialPageSize?: number;
}

interface UsePaginationReturn {
  /** Current page (1-indexed) */
  currentPage: number;
  /** Number of items per page */
  pageSize: number;
  /** Calculated offset for the API call */
  offset: number;
  /** The limit (same as pageSize, for API calls) */
  limit: number;
  /** Go to a specific page */
  goToPage: (page: number) => void;
  /** Update the page size and reset to page 1 */
  setPageSize: (size: number) => void;
  /** Reset to page 1 (e.g. when filters change) */
  resetPage: () => void;
}

/**
 * Custom hook to manage pagination state and compute limit/offset
 * for Django REST Framework LimitOffset pagination.
 */
export function usePagination(options?: UsePaginationOptions): UsePaginationReturn {
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSizeState] = useState(options?.initialPageSize ?? DEFAULT_PAGE_SIZE);

  const offset = (currentPage - 1) * pageSize;
  const limit = pageSize;

  const goToPage = useCallback((page: number) => {
    setCurrentPage(Math.max(1, page));
  }, []);

  const setPageSize = useCallback((size: number) => {
    setPageSizeState(size);
    setCurrentPage(1);
  }, []);

  const resetPage = useCallback(() => {
    setCurrentPage(1);
  }, []);

  return {
    currentPage,
    pageSize,
    offset,
    limit,
    goToPage,
    setPageSize,
    resetPage,
  };
}

interface UseClientPaginationReturn<T> extends UsePaginationReturn {
  /** Total number of items being paginated */
  totalCount: number;
  /** Items for the current page only */
  pageItems: T[];
}

/**
 * Same pagination state/behaviour as `usePagination`, for lists the API returns
 * in full (no limit/offset support). Slices locally and keeps the page in range
 * when the list shrinks (e.g. after a delete or a filter change).
 */
export function useClientPagination<T>(items: T[], options?: UsePaginationOptions): UseClientPaginationReturn<T> {
  const pagination = usePagination(options);
  const { currentPage, pageSize, goToPage } = pagination;
  const totalCount = items.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  useEffect(() => {
    if (currentPage > totalPages) goToPage(totalPages);
  }, [currentPage, totalPages, goToPage]);

  const offset = (safePage - 1) * pageSize;
  return {
    ...pagination,
    currentPage: safePage,
    offset,
    totalCount,
    pageItems: items.slice(offset, offset + pageSize),
  };
}

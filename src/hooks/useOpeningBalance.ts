import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { openingBalanceApi } from '../api/openingBalanceApi';
import { OpeningBalanceRequest } from '../types/openingBalance.types';

/**
 * Hook to fetch opening balance status
 * Gracefully handles 404 if backend endpoint not implemented yet
 */
export function useOpeningBalanceStatus() {
  return useQuery({
    queryKey: ['opening-balance-status'],
    queryFn: async () => {
      try {
        return await openingBalanceApi.getStatus();
      } catch (error: any) {
        // If endpoint doesn't exist yet (404), return default state
        if (error?.response?.status === 404) {
          return {
            isApplied: false,
            isConfirmedNone: false,
            appliedAt: null,
            appliedBy: null,
          };
        }
        throw error;
      }
    },
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes
    retry: (failureCount, error: any) => {
      // Don't retry on 404 (endpoint not implemented)
      if (error?.response?.status === 404) {
        return false;
      }
      // Retry other errors up to 3 times
      return failureCount < 3;
    },
  });
}

/**
 * Hook to fetch opening-balance summary for the applied/locked state.
 */
export function useOpeningBalanceSummary(enabled = true) {
  return useQuery({
    queryKey: ['opening-balance-summary'],
    queryFn: () => openingBalanceApi.getAppliedSummary(),
    enabled,
    staleTime: 5 * 60 * 1000,
    retry: (failureCount, error: any) => {
      if (error?.response?.status === 404) {
        return false;
      }
      return failureCount < 2;
    },
  });
}

/**
 * Hook to submit opening balance
 */
export function useSubmitOpeningBalance() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (payload: OpeningBalanceRequest) =>
      openingBalanceApi.submitOpeningBalance(payload),
    onSuccess: () => {
      // Invalidate status to reflect the change
      queryClient.invalidateQueries({ queryKey: ['opening-balance-status'] });
      queryClient.invalidateQueries({ queryKey: ['maintenance-payments'] }); // this month's bills are made now
      queryClient.invalidateQueries({ queryKey: ['society'] }); // the start date is fixed now
      queryClient.invalidateQueries({ queryKey: ['opening-balance-summary'] });
      queryClient.invalidateQueries({ queryKey: ['flats'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useConfirmNoOpeningBalances() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => openingBalanceApi.confirmNoBalances(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['opening-balance-status'] });
      queryClient.invalidateQueries({ queryKey: ['maintenance-payments'] }); // this month's bills are made now
      queryClient.invalidateQueries({ queryKey: ['society'] }); // the start date is fixed now
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useUndoNoOpeningBalancesConfirmation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => openingBalanceApi.undoNoBalancesConfirmation(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['opening-balance-status'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

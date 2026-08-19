import { getSupabaseClient } from './supabase';

export interface CreateCheckoutParams {
  amount: number; // en centimes (ex: 5000 pour 50,00 €)
  product_name: string;
  success_url?: string;
  cancel_url?: string;
  currency?: string;
}

export interface CreateCheckoutResponse {
  url?: string;
  session_id?: string;
  error?: string;
}

/**
 * Appelle l'Edge Function "create-checkout" sur Supabase
 */
export async function createStripeCheckout(
  params: CreateCheckoutParams
): Promise<CreateCheckoutResponse> {
  const supabase = getSupabaseClient();

  if (!supabase) {
    throw new Error('Supabase n\'est pas configuré. Veuillez renseigner l\'URL et la clé Supabase.');
  }

  try {
    const { data, error } = await supabase.functions.invoke('create-checkout', {
      body: params,
    });

    if (error) {
      console.error('Erreur appel Edge Function create-checkout:', error);
      return { error: error.message || 'Erreur lors de la création de la session de paiement' };
    }

    return data as CreateCheckoutResponse;
  } catch (err: any) {
    console.error('Exception création checkout:', err);
    return { error: err.message || 'Erreur inattendue' };
  }
}

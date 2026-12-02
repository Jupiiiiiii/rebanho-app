const env = import.meta.env

/**
 * Escolhe o backend: nuvem se o Firebase estiver configurado no .env, senão local.
 * Cada backend é carregado sob demanda, para o app ficar mais leve.
 */
export async function iniciarDados() {
  if (env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID) {
    const { iniciarNuvem } = await import('./backendNuvem')
    iniciarNuvem(
      {
        apiKey: env.VITE_FIREBASE_API_KEY,
        authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
        projectId: env.VITE_FIREBASE_PROJECT_ID,
        storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
        messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
        appId: env.VITE_FIREBASE_APP_ID,
      },
      env.VITE_FAZENDA_ID || 'sao-pedro',
    )
  } else {
    const { iniciarLocal } = await import('./backendLocal')
    iniciarLocal()
  }
}

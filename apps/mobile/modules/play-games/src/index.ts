import { requireOptionalNativeModule } from 'expo';

interface PlayGamesNative {
  initialize(): void;
  isAuthenticated(): Promise<boolean>;
  signIn(): Promise<boolean>;
  serverAuthCode(webClientId: string): Promise<string>;
}

/** The native module, or null on iOS, web and builds made before it was added. */
export const PlayGames = requireOptionalNativeModule<PlayGamesNative>('PlayGames');

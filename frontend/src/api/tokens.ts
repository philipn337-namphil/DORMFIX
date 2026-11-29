// Access token lives in memory only. The refresh token is kept in sessionStorage so a page reload
// in the same tab can restore the session; it is cleared when the tab closes. Never log either value.
const REFRESH_KEY = 'dormfix.refreshToken'

let accessToken: string | null = null

export const tokens = {
  getAccess: () => accessToken,
  getRefresh: () => sessionStorage.getItem(REFRESH_KEY),
  set(access: string, refresh: string) {
    accessToken = access
    sessionStorage.setItem(REFRESH_KEY, refresh)
  },
  clear() {
    accessToken = null
    sessionStorage.removeItem(REFRESH_KEY)
  },
}

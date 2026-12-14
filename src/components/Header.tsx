import { useState } from "react"
import AppBar from "@mui/material/AppBar"
import Toolbar from "@mui/material/Toolbar"
import IconButton from "@mui/material/IconButton"
import Menu from "@mui/material/Menu"
import MenuItem from "@mui/material/MenuItem"
import Button from "@mui/material/Button"
import Dialog from "@mui/material/Dialog"
import { Menu as MenuIcon, ChartNoAxesCombined, CalendarDays } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { LoginForm } from "./LoginForm"

type HeaderProps = { signedIn: boolean; showLogs: boolean }

export default function Header({ signedIn, showLogs }: HeaderProps) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const [loginOpen, setLoginOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(false)

  async function signOut() {
    setPending(true)
    setError(false)
    try {
      const { error } = await supabase.auth.signOut({ scope: "local" })
      if (error) setError(true)
    } catch {
      setError(true)
    } finally {
      setPending(false)
    }
  }

  return (
    <AppBar position="static" elevation={0} sx={{ bgcolor: "#151e30" }}>
      <Toolbar>
        <IconButton
          edge="start" color="inherit" aria-label="Open navigation"
          aria-haspopup="menu" aria-expanded={!!anchor}
          aria-controls={anchor ? "site-navigation" : undefined}
          onClick={event => setAnchor(event.currentTarget)}
        >
          <MenuIcon aria-hidden="true" />
        </IconButton>
        <Menu
          id="site-navigation" anchorEl={anchor} open={!!anchor}
          onClose={() => setAnchor(null)}
          MenuListProps={{ "aria-label": "Main navigation" }}
        >
          <MenuItem component="a" href="#/" selected={!showLogs}
            aria-current={!showLogs ? "page" : undefined} onClick={() => setAnchor(null)}>
            <ChartNoAxesCombined size={18} aria-hidden="true" />&nbsp; Well-being profile
          </MenuItem>
          <MenuItem component="a" href="#/daily-logs" selected={showLogs}
            aria-current={showLogs ? "page" : undefined} onClick={() => setAnchor(null)}>
            <CalendarDays size={18} aria-hidden="true" />&nbsp; Daily logs
          </MenuItem>
        </Menu>
        <a className="brand-link" href="#/">My Life Index</a>
        {signedIn ? (
          <Button color="inherit" disabled={pending} onClick={signOut}>
            {pending ? "Signing out..." : "Sign out"}
          </Button>
        ) : !showLogs && (
          <Button color="inherit" onClick={() => setLoginOpen(true)}>Login</Button>
        )}
      </Toolbar>
      {error && <p role="alert">Could not sign out. Please try again.</p>}
      <Dialog
        open={loginOpen && !showLogs} aria-label="Account access"
        onClose={() => setLoginOpen(false)} maxWidth="xs" fullWidth
      >
        <LoginForm />
      </Dialog>
    </AppBar>
  )
}

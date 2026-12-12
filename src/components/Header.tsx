import AppBar from "@mui/material/AppBar";
import Toolbar from "@mui/material/Toolbar";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import {LoginForm} from "./LoginForm"
import {useState} from "react";
import Dialog from "@mui/material/Dialog";

export default function Header() {
    const [loginOpen, setLoginOpen] = useState(false);
    return (
        <AppBar position="static">
            <Toolbar>
                {/*Inside the IconButton, we 
                    can render various icons*/}
                <IconButton
                    size="large"
                    edge="start"
                    color="inherit"
                    aria-label="menu"
                    sx={{ mr: 2 }}
                >
                
                </IconButton>
                {/* The Typography component applies 
                     default font weights and sizes */}

                <Typography
                    variant="h6"
                    component="div"
                    sx={{ flexGrow: 1 }}
                >
                    My Life Index
                </Typography>
                <Button 
                color="inherit" onClick={() => setLoginOpen(true)}
                >
                    Login
                </Button>
                <Dialog 
                    open={loginOpen}
                    onClose={() => setLoginOpen(false)}
                    maxWidth="xs"
                    fullWidth
                >
                    <LoginForm />
                </Dialog>
            </Toolbar>
        </AppBar>
    );
}
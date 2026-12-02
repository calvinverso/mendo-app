import React from 'react';
import './App.scss';
import {
  BrowserRouter as Router,
  Routes,
  Route,
  useParams,
} from "react-router-dom";

import { handleCallback, isLoggedIn } from './spotify/auth';
import { getMe } from './spotify/api';

/*COMPONENTS*/
import Landing from './components/Landing';
import Home from './components/Home';
import Create from './components/Create'
import PlaylistPage from './components/PlaylistPage';


//Reads the playlist id from the URL so /playlist/:id also works as a direct link
function PlaylistRoute() {
  const { id } = useParams();
  return <PlaylistPage id={id || ''} />;
}


interface Props { }

interface State {
  userData: { display_name: string }, //The user's data provided by Spotify
  ready: boolean //False while finishing the Spotify login, so the Landing page doesn't flash
};


class App extends React.Component<Props, State> {

  state: State = {
    userData: null,
    ready: false
  };

  async componentDidMount() {
    //Spotify sends the user back to /callback after login (PKCE, see spotify/auth.ts)
    if (window.location.pathname === '/callback') {
      await handleCallback();
      window.history.replaceState(null, '', '/');
    }
    await this.getInfo();
    this.setState({ ready: true });
  }

  /**
   * Obtains a user's general info after login
   */
  async getInfo() {
    if (!isLoggedIn()) return;
    try {
      this.setState({ userData: await getMe() });
    } catch (error) {
      console.error(error);
    }
  }

  render() {
    if (!this.state.ready) return <div className="App" />;
    const loggedIn = !!this.state.userData;
    return (
      <Router>
        <div className="App" >
          <Routes>
            <Route path="/playlist/:id" element={loggedIn ? <PlaylistRoute /> : <Landing />} />
            <Route path="/create" element={loggedIn ? <Create /> : <Landing />} />
            {/** If user data exists, render Home Page if not Landing Page*/}
            <Route path="*" element={loggedIn ? <Home /> : <Landing />} />
          </Routes>
        </div>
      </Router>
    );
  }
}

export default App;

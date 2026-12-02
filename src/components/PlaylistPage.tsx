import React from 'react';
import './PlaylistPage.scss';
//import queryString from 'query-string';
import {
    Link
} from "react-router";
import ScrollAnimation from './ScrollAnimation';
import { getPlaylist } from '../spotify/api';
import { log, logError } from '../log';

/*LOGOS*/
import mendo_light from '../images/mendo-light.svg'
//import mendo_red from '../images/mendo-red.svg'

/*GRAPHICS*/
//import fireplace from '../images/fireplace.png'
//import couch from '../images/couch.png';
import playlist from '../images/playlist.svg'




interface Props {
    id: string,
}

interface State {
    playlistInfo: { name: string, owner: string, url: string, image: string, tracks: [{ name: string, artist: string, album: string, image: string }] }
    id: string
};


class PlaylistPage extends React.Component<Props, State> {

    state: State = {
        playlistInfo: { name: '', owner: '', url: '', image: '', tracks: [{ name: '', artist: '', album: '', image: '' }] },
        id: ''
    };
    componentDidMount() {
        this.getInfo();
        //console.log(this.state.userData)
    }

    //Obtains the playlist's required information using the id received as props
    getInfo() {
        if (this.props.id) {
            this.setState({ id: this.props.id })
            getPlaylist(this.props.id).then((response: any) => {
                var playlist: { name: string, owner: string, url: string, image: string, tracks: [{ name: string, artist: string, album: string, image: string }] }
                var tracks: [{ name: string, artist: string, album: string, image: string }] = [{ name: '', artist: '', album: '', image: '' }];
                var track;
                //Since Feb 2026 a playlist's songs are under items.items[].item (was tracks.items[].track)
                (response.items?.items || []).forEach((entry) => {
                    if (!entry.item) return; //unavailable or local songs come back empty
                    track = {
                        name: entry.item.name,
                        artist: entry.item.artists?.[0]?.name,
                        album: entry.item.album?.name,
                        image: entry.item.album?.images?.[0]?.url
                    }

                    tracks.push(track);
                })
                playlist = {
                    name: response.name,
                    owner: response.owner.display_name,
                    url: response.external_urls.spotify,
                    image: response.images?.[0]?.url,
                    tracks: tracks
                }
                log('playlist.page_loaded', { songs: tracks.length - 1 }, tracks.length > 1 ? 'info' : 'warn');
                this.setState({ playlistInfo: playlist })
            }).catch((error) => logError('playlist.page_failed', error))
        }

    }

    handlePlay(id) {
        log('playlist.play_clicked');
        window.open("https://open.spotify.com/playlist/" + id, '_blank');
    }

    render() {

        //Iterates and returns every single track in a playlist
        let tracks = this.state.playlistInfo.tracks.filter((track, i) => i > 0).map((track, i) => {
            return (
                <ScrollAnimation animateIn="fadeIn" animateOnce={true}>
                    <div className="track-comp">
                        <img src={track.image} className="album" alt={track.album} />
                        <div className="track-info">
                            <h2>{track.name}</h2>
                            <h3>{track.artist}</h3>
                            <h4>{track.album}</h4>
                        </div>
                    </div>
                </ScrollAnimation>
            )
        })

        let { name, owner, /*image*/ } = this.state.playlistInfo;
        return (
            <div className="playlist-page">
                <div className="navbar">
                    <Link to="/">
                        <img src={mendo_light} className="logo" alt="logo" />
                    </Link>
                </div>

                <div className="playlist-container">
                    <ScrollAnimation animateIn="fadeInUp" className="playlist-info">

                        <img src={playlist} className="artwork" alt="mendo-playlist"/>
                        <h1>{name}</h1>
                        <h3>by {owner}</h3>
                        <button className="main-btn"
                            onClick={() => this.handlePlay(this.props.id)}>Play</button>

                    </ScrollAnimation>
                    <ScrollAnimation animateIn="fadeInUp" delay={1000}>
                        <div className="track-container">
                            {tracks}
                        </div>
                    </ScrollAnimation>
                </div>

            </div>
        );
    }
}

export default PlaylistPage;

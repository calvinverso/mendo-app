import React from 'react';
import ScrollAnimation from './ScrollAnimation';
import { LeftCircleOutlined, RightCircleFilled, LoadingOutlined } from '@ant-design/icons';
import PlaylistPage from './PlaylistPage';
import { Link } from "react-router";
import { createMendoPlaylist } from '../spotify/mendo';
import { log, logError, since } from '../log';

import './Create.scss';

/*LOGOS*/
import mendo_pink from '../images/mendo.svg'
//import mendo_red from '../images/mendo-red.svg'
import mendo_dark from '../images/mendo-dark.svg';

/*GRAPHICS*/
import fireplace from '../images/fireplace.png'
import run from '../images/run.png';
import dance from '../images/dance.png';
//import drinks from '../images/drinks.png';
import selfie from '../images/selfie.png';
import vr from '../images/vr.png'

interface Props { }

const TOTAL_STEPS = 5; //4 questions, then naming the playlist

/**
 * Where the person is in the quiz: "New playlist · 2 of 5" over one segment per step.
 * Uses the screen's text colour, so it matches each question's colours.
 */
function StepBar({ step }: { step: number }) {
    return (
        <div className="step-bar">
            <p className="step-caption">
                New playlist <span aria-hidden="true">·</span> <span className="sr-only">step </span>{step} of {TOTAL_STEPS}
            </p>
            <div className="step-segments" aria-hidden="true">
                {Array.from({ length: TOTAL_STEPS }, (_, i) => (
                    <span key={i} className={i < step ? 'done' : ''} />
                ))}
            </div>
        </div>
    );
}


/**
 * selected: Indicated selected answer for current question
 * currentQuestion
 * target_energy: Value from 0.0 to 1.0 indicating desired tracks' target energy parameter
 * target_danceability: Value from 0.0 to 1.0 indicating desired tracks' target danceability parameter
 * target_valence: Value from 0.0 to 1.0 indicating desired tracks' target valence parameter
 * target_populariy: Value from 0 to 100 indicating desired popularity parameter
 * playlistName: Name provided by user
 * playlistRequested: Flag to indicate if playlist has started creation
 * createdId: The created playlist ID
 * failed: True if creating the playlist went wrong
 */
interface State {
    selected: number,
    currentQuestion: number,

    target_energy: number,
    target_danceability: number,
    target_valence: number,
    target_popularity: number,
   
    playlistName: string,

    playlistRequested: boolean,
    createdId: string,
    failed: boolean,

};

class Create extends React.Component<Props, State> {

    state: State = {
        selected: 0,
        currentQuestion: 0,

        //Default fallback parameter values
        target_energy: 5,
        target_danceability: 5,
        target_popularity: 5,
        target_valence: 5,

        //Default playlist name 
        playlistName: "Mendo's Awesome Mix", 

        playlistRequested: false,
        createdId: null,
        failed: false

    };
    //Names the browser tab after the page while the quiz is open
    componentDidMount() {
        document.title = 'Create playlist · mendo';
    }

    componentWillUnmount() {
        document.title = 'mendo';
    }

    //Returns user to previous question
    handleLast = () => {
        log('quiz.back', { from: this.state.currentQuestion + 1 });
        this.setState({ currentQuestion: this.state.currentQuestion - 1, selected: 0 })
    }
    
    //Moves user to next question
    handleNext(category) {
        if (category === "energy") {
            this.setState({
                target_energy: this.state.selected * 0.2
            })
        } else if (category === "dance") {
            this.setState({
                target_danceability: this.state.selected * 0.2
            })
        } else if (category === "mood") {
            this.setState({
                target_valence: this.state.selected * 0.2
            })
        } else if (category === "trendy") {
            this.setState({
                target_popularity: this.state.selected * 17
            })
        }
        //The answer (1 to 5) is a preference, not personal data
        log(this.state.selected ? 'quiz.answered' : 'quiz.next_without_answer',
            { step: this.state.currentQuestion + 1, question: category, answer: this.state.selected || undefined });
        if (this.state.selected !== 0) {
            this.setState({ currentQuestion: this.state.currentQuestion + 1, selected: 0 })
        }
    }

    //A playlist an earlier try made but couldn't add songs to; Try again fills it instead of making another
    emptyPlaylistId: string | undefined = undefined;
    createAttempts = 0;

    //Creates the playlist on the user's Spotify account (see spotify/mendo.ts for the recipe)
    createPlaylist = async () => {
        this.setState({
            playlistRequested: true,
            failed: false
        })

        this.createAttempts++;
        const start = performance.now();
        //Whether the user kept the default name, not the name itself
        log('playlist.create_clicked', {
            attempt: this.createAttempts,
            customName: this.state.playlistName !== "Mendo's Awesome Mix",
            fillingEarlierPlaylist: !!this.emptyPlaylistId,
        });

        try {
            const id = await createMendoPlaylist({
                energy: this.state.target_energy,
                danceability: this.state.target_danceability,
                valence: this.state.target_valence,
                popularity: this.state.target_popularity
            }, this.state.playlistName, this.emptyPlaylistId, (newId) => { this.emptyPlaylistId = newId; });
            this.emptyPlaylistId = undefined;
            log('playlist.created', { attempt: this.createAttempts, ms: since(start) });
            this.setState({ createdId: id })
        } catch (error) {
            logError('playlist.create_failed', error, {
                attempt: this.createAttempts,
                stage: (error as { stage?: string })?.stage,
                emptyPlaylistLeft: !!this.emptyPlaylistId,
                ms: since(start),
            });
            this.setState({ failed: true })
        }
    }

    render() {

        //Returns questions to request a user's playlist preferences 
        let renderQuestions = questions.map((item, i) => {
            var lowVal = item.lowValue;
            var highVal = item.highValue;
            let scale = [1, 2, 3, 4, 5].map((number, j) => {
                return (
                    <span>
                        <ScrollAnimation animateIn="fadeInLeft" delay={j * 200}>
                            {this.state.selected === j + 1 ?
                                <div className="circle animated fadeIn">
                                    <span className="selected"
                                        style={{ borderColor: item.secondaryColor }}
                                        onClick={() => {
                                            this.setState({ selected: 0, })
                                        }}>
                                        {number}
                                    </span>
                                </div>
                                :
                                <span className="unselected" onClick={() => {
                                    this.setState({ selected: j + 1 })
                                }}>
                                    {number}</span>
                            }
                        </ScrollAnimation>

                        <div className="description">
                            {j === 0 ? lowVal : j === 4 ? highVal : '.'}
                        </div>
                    </span>
                )
            })

            return (
                <div>
                    {this.state.currentQuestion === i ?

                        <div className="question" style={item.style}>
                            <div className="navbar">
                                <Link to="/">
                                    <img src={item.secondaryColor === "#ffabca" ? mendo_pink : mendo_dark}
                                        className="logo" alt="logo" />
                                </Link>
                            </div>
                            <StepBar step={i + 1} />
                            <div className="main-section">
                                <span className="category outline"
                                    style={{ WebkitTextStrokeColor: item.secondaryColor }}>
                                    <ScrollAnimation animateIn="fadeInRight">
                                        <span>{item.category}</span>
                                    </ScrollAnimation>
                                    <ScrollAnimation animateIn="fadeInRight">
                                        <span>{item.category}</span>
                                    </ScrollAnimation>
                                    <ScrollAnimation animateIn="fadeInRight">
                                        <span>{item.category}</span>
                                    </ScrollAnimation>
                                </span>
                                <ScrollAnimation animateIn="fadeInLeft" animateOut="fadeOutLeft" className="graphic-wrap">
                                    <img src={item.graphic} className="question-graphic" alt="art-graphic"></img>
                                </ScrollAnimation>

                                <div className="question-section">

                                    <div className="text-area">
                                        <ScrollAnimation animateIn="fadeInUp">
                                            <h1>{item.question}</h1>
                                        </ScrollAnimation>
                                        <ScrollAnimation animateIn="fadeInUp">
                                            <p>{item.description}</p>
                                        </ScrollAnimation>
                                    </div>
                                    <div className="numbers">
                                        {scale}
                                    </div>


                                </div>
                                <div className="bottom-nav">
                                    {i !== 0 ?
                                        <button className="back" aria-label="Previous question" onClick={this.handleLast}>
                                            <LeftCircleOutlined style={{ color: item.secondaryColor }} />
                                        </button>
                                        :
                                        //First question: going back leaves the quiz for the dashboard
                                        <Link to="/" className="back" aria-label="Back to your dashboard">
                                            <LeftCircleOutlined style={{ color: item.secondaryColor }} />
                                        </Link>}
                                    <button className="next" aria-label="Next question" onClick={() => { this.handleNext(item.category) }}>
                                        <RightCircleFilled style={{ color: item.secondaryColor }} />
                                    </button>
                                </div>
                            </div>
                        </div>
                        : ''}

                </div>
            )
        })

        return (
            <div>
                <div style={{ backgroundColor: "#122a4d" }}>
                    {renderQuestions}
                </div>
                {this.state.currentQuestion >= 4 && !this.state.playlistRequested ?

                    <div className="name-playlist">
                        <div className="navbar">
                            <img src={mendo_pink}
                                className="logo" alt="logo" />
                        </div>
                        <StepBar step={TOTAL_STEPS} />
                        <div className="final-section">
                            <ScrollAnimation animateIn="fadeInLeft" animateOut="fadeOutLeft" className="graphic-wrap">
                                <img src={vr} className="question-graphic" alt="vr-graphic"></img>
                            </ScrollAnimation>
                            <div className="input-section">
                                <ScrollAnimation animateIn="fadeInUp" >
                                    <h1>Finally, let's name this masterpiece</h1>
                                </ScrollAnimation>
                                <ScrollAnimation animateIn="fadeInUp" >
                                    <input placeholder="Mendo's Awesome Mix"
                                        onChange={
                                            (event) => { this.setState({ playlistName: event.target.value }) }}
                                    />
                                </ScrollAnimation>
                                <ScrollAnimation animateIn="fadeInUp" >
                                    <button className="main-bt" onClick={this.createPlaylist}>CREATE</button>
                                </ScrollAnimation>
                            </div>
                        </div>
                        <div className="bottom-nav">
                            <button className="back" aria-label="Previous question" onClick={this.handleLast}>
                                <LeftCircleOutlined style={{ color: "#ffabca" }} />
                            </button>
                        </div>

                    </div>

                    : (this.state.playlistRequested ?
                        (!this.state.createdId ?

                            <div className="creating">
                                {this.state.failed ?
                                    <ScrollAnimation animateIn="fadeInUp">
                                        <h1>Couldn't create your playlist</h1>
                                        <button className="main-bt" onClick={this.createPlaylist}>TRY AGAIN</button>
                                    </ScrollAnimation>
                                    :
                                    <>
                                        <ScrollAnimation animateIn="fadeInUp">
                                            <h1>Your next experience is almost ready</h1>
                                        </ScrollAnimation>
                                        <ScrollAnimation animateIn="fadeInUp">
                                            <LoadingOutlined className="loading" spin />
                                        </ScrollAnimation>
                                    </>
                                }
                            </div>
                            :
                            <PlaylistPage id={this.state.createdId} />
                        ) : '')
                }


            </div>
        );
    }
}

export default Create;


const questions = [
    {
        category: "energy",
        question: "How energetic do you feel?",
        description: "Energetic tracks feel fast, loud and noisy",
        lowValue: "Low",
        highValue: "High",
        graphic: run,
        style: { backgroundColor: "#e33065", color: "white" },
        primaryColor: "#e33065",
        secondaryColor: "white"
    },
    {
        category: "dance",
        question: "How much do you want to dance?",
        description: "Based on tempo, rhythm stability, beat strength, and overall regularity",
        lowValue: "Let's chill",
        highValue: "Let's rock",
        graphic: dance,
        style: { backgroundColor: "#1252c9", color: "#ffabca" },
        primaryColor: "#1252c9",
        secondaryColor: "#ffabca"
    }
    ,
    {
        category: "trendy",
        question: "How trendy do you want your songs?",
        description: "The popularity is based on the total number of plays the track has had and how recent those plays are.",
        lowValue: "Niche af",
        highValue: "Popular",
        graphic: selfie,
        style: { backgroundColor: "#30c8f2", color: "#122a4d" },
        primaryColor: "#30c8f2",
        secondaryColor: "#122a4d"
    },
    {
        category: "mood",
        question: "How's your mood?",
        description: "Songs with high valence tend to have a positive mood, while tracks with low valence sound more negative",
        lowValue: "Negative",
        highValue: "Positive",
        graphic: fireplace,
        style: { backgroundColor: "#FF7BAC", color: "#122a4d" },
        primaryColor: "#FF7BAC",
        secondaryColor: "#122a4d"
    }
]
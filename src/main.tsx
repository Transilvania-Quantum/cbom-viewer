import { render } from 'preact';
import '@visuals/tokens.css';
import '@visuals/components/bundle.css';
import './styles/fonts.css';
import './styles/app.css';
import { App } from './ui/App';

render(<App />, document.getElementById('app')!);

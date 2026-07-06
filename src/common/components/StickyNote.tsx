// Copyright (C) 2022 reallyread.it, inc.
//
// This file is part of Readup.
//
// Readup is free software: you can redistribute it and/or modify it under the terms of the GNU Affero General Public License version 3 as published by the Free Software Foundation.
//
// Readup is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU Affero General Public License for more details.
//
// You should have received a copy of the GNU Affero General Public License version 3 along with Foobar. If not, see <https://www.gnu.org/licenses/>.

import * as React from 'react';
import { type Argument as ClassValue } from 'classnames';
import classNames = require('classnames');

const StickyNote = ({
	type = 'inclined',
	...props
}: {
	type?: 'straight' | 'inclined';
	children: React.ReactNode;
	className?: ClassValue;
}) => (
	<span
		className={classNames(
			'sticky-note_zcw6jg',
			{ 'type--straight': type === 'straight' },
			props.className
		)}
	>
		{props.children}
	</span>
);

export default StickyNote;

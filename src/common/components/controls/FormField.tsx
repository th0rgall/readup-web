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
import classNames from 'classnames';
import { type Argument as ClassValue } from 'classnames';

export type LabelPosition = 'horizontal' | 'vertical' | 'auto';
interface Props {
	label: string;
	children?: React.ReactNode;
	className?: ClassValue;
	labelPosition?: LabelPosition;
	subtext?: string;
}
const render = ({
	label,
	children,
	className,
	labelPosition = 'auto',
	subtext,
}: Props) => (
	<div
		className={classNames('form-field_uv9cq4', className)}
		data-label-position={labelPosition}
	>
		<div className={classNames('control', labelPosition)}>
			<label>{label}</label>
			<div className="field-container">{children}</div>
		</div>
		{subtext ? <div className="subtext">{subtext}</div> : null}
	</div>
);
export default render;
